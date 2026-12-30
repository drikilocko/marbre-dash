import { motion } from 'framer-motion';

export function SplashScreen() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-6"
      role="status"
      aria-label="Chargement de l'application"
    >
      <motion.img
        src="/logo.svg"
        alt=""
        className="h-16 w-16 rounded-[18px] shadow-glow"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
      />
      <div className="h-1 w-40 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full w-1/3 rounded-full bg-primary"
          animate={{ x: ['-100%', '300%'] }}
          transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
        />
      </div>
      <p className="text-sm text-muted-foreground">Préparation de votre espace…</p>
    </div>
  );
}
