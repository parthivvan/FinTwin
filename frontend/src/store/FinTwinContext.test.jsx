import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FinTwinProvider, useFinTwin } from './FinTwinContext';
import { fetchConversationMessagesAPI } from '../api';
import { demoMonths } from '../lib/twinEngine';
import { STORAGE_KEYS } from '../lib/format';

vi.mock('../api', () => ({
  healthCheck: async () => ({ status: 'ok' }),
  fetchFinancialMonthsAPI: async () => [],
  fetchSuggestedPromptsAPI: async () => [],
  fetchConversationsAPI: async () => [{ id: 'existing', title: 'Saved' }],
  fetchConversationMessagesAPI: vi.fn(),
  renameConversationAPI: async () => {},
  askChatStream: async (_, __, events) => {
    events.onStart();
    events.onToken('Live reply');
    events.onMetadata({ confidence: null, key_figures: [{ label: 'Credit Score', value: '0' }] });
    events.onDone();
  },
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('keeps a live reply when a stale history request finishes after streaming', async () => {
  const email = 'test@example.com';
  localStorage.setItem(STORAGE_KEYS.user, JSON.stringify({ email }));
  localStorage.setItem(STORAGE_KEYS.token, 'test-token');
  localStorage.setItem('fintwinai:owner', email);
  let resolveHistory;
  const pending = new Promise((resolve) => { resolveHistory = resolve; });
  fetchConversationMessagesAPI.mockReturnValue(pending);
  const { result } = renderHook(useFinTwin, {
    wrapper: ({ children }) => (
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <FinTwinProvider>{children}</FinTwinProvider>
      </MemoryRouter>
    ),
  });
  await waitFor(() => {
    expect(result.current.backendOnline).toBe(true);
    expect(fetchConversationMessagesAPI).toHaveBeenCalledWith('existing');
  });
  act(() => result.current.setMonths(demoMonths));
  await act(async () => result.current.handleQuestionSend(null, 'Show spending'));
  await act(async () => resolveHistory([{ id: 'old', role: 'user', content: 'Earlier question' }]));
  expect(result.current.chat.map((message) => message.text)).toEqual(['Show spending', 'Live reply']);
  expect(result.current.chat[1].confidence).toBeNull();
  expect(result.current.chat[1].keyFigures[0].value).toBe('Not entered');
});
