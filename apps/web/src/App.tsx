import { healthSchema, type Health } from '@clinic/shared';
import { useQuery } from '@tanstack/react-query';

async function getHealth(): Promise<Health> {
  const response = await fetch('/health');
  if (!response.ok) throw new Error('API unavailable');
  return healthSchema.parse(await response.json());
}

export function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: getHealth, retry: false });

  let message = 'Server is running.';
  if (health.isPending) message = 'Checking the server…';
  if (health.isError) message = 'Server not reachable. Start the API and reload.';

  return (
    <main className="mx-auto max-w-xl px-6 py-16 text-slate-900">
      <h1 className="text-3xl font-semibold">Clinic SaaS</h1>
      <p role="status" className="mt-4 border-l-4 border-teal-700 pl-4">
        {message}
      </p>
    </main>
  );
}
