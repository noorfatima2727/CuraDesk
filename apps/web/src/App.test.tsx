// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function renderApp(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows that the server is running', async () => {
    const body = { status: 'ok', timestamp: new Date().toISOString() };
    renderApp(new Response(JSON.stringify(body)));
    expect(await screen.findByText('Server is running.')).toBeTruthy();
  });

  it('shows a message when the server fails', async () => {
    renderApp(new Response('', { status: 500 }));
    expect(await screen.findByText(/Server not reachable/)).toBeTruthy();
  });
});
