import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'framer-motion';
import {
  Calculator,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  NotebookPen,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/auth/AuthContext';
import { DEMO_PASSWORD } from '@/auth/authService';
import { BrandMark } from '@/components/layout/BrandMark';
import { notify } from '@/components/shared/Toaster';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useDataRuntime } from '@/data/DataContext';
import { errorMessage } from '@/data/repository';
import { DEMO_EMAILS } from '@/data/seed';
import { SplashScreen } from './SplashScreen';

const schema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide'),
  password: z.string().min(1, 'Mot de passe requis'),
});
type FormValues = z.infer<typeof schema>;

const DEMO: { email: string; role: string; icon: LucideIcon }[] = [
  { email: DEMO_EMAILS.admin, role: 'Administrateur', icon: Crown },
  { email: DEMO_EMAILS.comptable, role: 'Comptable', icon: Calculator },
  { email: DEMO_EMAILS.secretaire, role: 'Secrétaire', icon: NotebookPen },
];

export default function LoginPage() {
  const { status, signIn, lastSignOutReason } = useAuth();
  const runtime = useDataRuntime();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const local = runtime.config.mode === 'local';

  if (status === 'booting') return <SplashScreen />;
  if (status === 'authenticated') return <Navigate to="/" replace />;

  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const s = await signIn(values.email, values.password);
      notify.success(
        `Bonjour ${s.user.full_name.split(' ')[0]} !`,
        `Connecté en tant que ${s.role.name}.`,
      );
      navigate(from === '/connexion' ? '/' : from, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  const quickLogin = (email: string) => {
    form.setValue('email', email);
    form.setValue('password', DEMO_PASSWORD);
    void onSubmit();
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Panneau de marque */}
      <div className="relative hidden overflow-hidden border-r border-border lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(800px_500px_at_20%_10%,hsl(var(--primary)/0.22),transparent_60%)]" />
        <div className="pointer-events-none absolute -bottom-40 -right-40 h-[520px] w-[520px] rounded-full border border-primary/15" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-[360px] w-[360px] rounded-full border border-primary/10" />
        <BrandMark className="relative" />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative max-w-lg"
        >
          <h1 className="font-display text-5xl font-semibold leading-[1.05]">
            Toute la marbrerie,
            <br />
            <span className="bg-gradient-to-r from-primary-ink to-primary bg-clip-text text-transparent">
              d’un seul regard.
            </span>
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">
            Clients, devis, atelier, stock de tranches, chantiers, RH, paie et trésorerie — réunis
            dans un seul outil, aussi simple qu’une application de téléphone.
          </p>
        </motion.div>
        <p className="relative text-xs text-muted-foreground">
          © {new Date().getFullYear()} Artech Marbrerie · Lomé, Togo
        </p>
      </div>

      {/* Formulaire */}
      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-md"
        >
          <BrandMark className="mb-8 lg:hidden" />
          <Card className="p-6 sm:p-8">
            <h2 className="font-display text-2xl font-semibold">Connexion</h2>
            <p className="mt-1 text-sm text-muted-foreground">Accédez à votre espace de gestion.</p>
            {lastSignOutReason === 'idle' && (
              <p className="mt-4 rounded-control border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
                Session verrouillée après inactivité. Reconnectez-vous.
              </p>
            )}
            <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
              <FormField label="E-mail" error={form.formState.errors.email?.message}>
                <Input
                  icon={Mail}
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder="prenom@artech.tg"
                  {...form.register('email')}
                />
              </FormField>
              <FormField label="Mot de passe" error={form.formState.errors.password?.message}>
                <Input
                  icon={KeyRound}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  {...form.register('password')}
                  end={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                      aria-label={
                        showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                      }
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />
              </FormField>
              {error && (
                <p
                  role="alert"
                  className="rounded-control border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
                >
                  {error}
                </p>
              )}
              <Button
                type="submit"
                size="xl"
                loading={form.formState.isSubmitting}
                className="mt-2 w-full"
              >
                Se connecter
              </Button>
            </form>

            {local && (
              <div className="mt-8">
                <div className="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  Comptes de démonstration
                  <span className="h-px flex-1 bg-border" />
                </div>
                <div className="grid gap-2">
                  {DEMO.map((d) => {
                    const Icon = d.icon;
                    return (
                      <button
                        key={d.email}
                        type="button"
                        onClick={() => quickLogin(d.email)}
                        className="flex min-h-12 items-center gap-3 rounded-control border border-border px-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary-ink">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="flex-1">
                          <span className="block font-medium">{d.role}</span>
                          <span className="block text-xs text-muted-foreground">{d.email}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  Mot de passe : <span className="font-mono text-foreground">{DEMO_PASSWORD}</span>{' '}
                  · mode local (données de démonstration)
                </p>
              </div>
            )}
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
