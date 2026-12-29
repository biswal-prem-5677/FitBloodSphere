import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { sdk } from '@/services/sdk';
import { setUser } from '@/store/userSlice';
import { GENERIC_AUTH } from '@/config/app.config';
import { Button } from '@/components/ui/button';
import AuthLayout from './AuthLayout';
import { Loader2 } from 'lucide-react';

export default function Callback() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    async function completeAuth() {
      try {
        await sdk.session.ready;
        const user = await sdk.session.getUser();
        if (!mounted) return;
        if (!user) {
          setError('The confirmation link could not establish a session. Please sign in and try again.');
          return;
        }
        dispatch(setUser(user));
        navigate(GENERIC_AUTH.redirectAfterAuth ?? '/', { replace: true });
      } catch (err) {
        if (mounted) setError(err?.message || 'Account verification failed.');
      }
    }
    completeAuth();
    return () => { mounted = false; };
  }, [dispatch, navigate]);

  return (
    <AuthLayout
      title={error ? 'Verification could not be completed' : 'Verifying your account'}
      description={error ?? 'Please wait while we confirm your email and restore your session.'}
      icon={error ? 'AlertCircle' : 'LoaderCircle'}
    >
      {error ? (
        <Button asChild className="w-full"><Link to="/login">Return to sign in</Link></Button>
      ) : (
        <div className="flex justify-center py-3"><Loader2 className="size-7 animate-spin text-muted-foreground" /></div>
      )}
    </AuthLayout>
  );
}
