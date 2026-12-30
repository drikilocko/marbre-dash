import { Suspense, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { AppProviders } from './providers';
import { createAppRouter } from './router';
import { SplashScreen } from './pages/SplashScreen';

export default function App() {
  const [router] = useState(createAppRouter);
  return (
    <AppProviders>
      <Suspense fallback={<SplashScreen />}>
        <RouterProvider router={router} future={{ v7_startTransition: true }} />
      </Suspense>
    </AppProviders>
  );
}
