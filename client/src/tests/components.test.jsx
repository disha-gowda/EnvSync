import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from '../pages/LoginPage.jsx';
import { RegisterPage } from '../pages/RegisterPage.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { ProjectsPage } from '../pages/ProjectsPage.jsx';
import { ConfigImportPage } from '../pages/ConfigImportPage.jsx';
import { ComparePage } from '../pages/ComparePage.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { _id: 'u1', name: 'Test User', email: 'test@envsync.dev' },
    isAuthenticated: true,
    loading: false,
    login: vi.fn().mockResolvedValue({}),
    register: vi.fn().mockResolvedValue({}),
    logout: vi.fn().mockResolvedValue({}),
  }),
}));

const mockGet = vi.fn();
const mockPost = vi.fn();
vi.mock('../api/client.js', () => ({
  api: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  downloadBlob: vi.fn(),
  setCsrfToken: vi.fn(),
}));

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
});

describe('Frontend Core Flows', () => {
  it('validates LoginPage email and required password', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(await screen.findByText(/password is required/i)).toBeInTheDocument();
  });

  it('validates RegisterPage password confirmation mismatch', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );
    await user.type(screen.getByLabelText(/full name/i), 'Disha Gowda');
    await user.type(screen.getByLabelText(/email address/i), 'disha@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass@1');
    await user.type(screen.getByLabelText(/confirm password/i), 'Different@2');
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
  });

  it('renders DashboardPage empty state when user has zero projects', async () => {
    mockGet.mockResolvedValue({
      data: {
        data: {
          cards: {
            totalProjects: 0,
            totalEnvironments: 0,
            totalConfigurationKeys: 0,
            missingRequiredConfigurations: 0,
            invalidConfigurations: 0,
            deploymentReadyEnvironments: 0,
            blockedEnvironments: 0,
            averageReadiness: null,
          },
          environmentReadinessChart: [],
          healthBreakdown: [],
          changesOverTime: [],
          projectsRequiringAttention: [],
          recentReports: [],
          recentActivity: [],
        },
      },
    });
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/no projects audited yet/i)).toBeInTheDocument();
  });

  it('renders DashboardPage error state when API fails', async () => {
    mockGet.mockRejectedValue(new Error('Network down'));
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/network down/i);
  });

  it('renders ProjectsPage cards and opens creation modal', async () => {
    const user = userEvent.setup();
    mockGet.mockResolvedValue({
      data: {
        data: {
          projects: [
            {
              _id: 'p1',
              name: 'Payment Service',
              description: 'Handles payments',
              technologyStack: 'Node.js, MongoDB',
              environmentCount: 4,
              readinessScore: 75,
              healthStatus: 'BLOCKED',
              missingKeysCount: 1,
              updatedAt: new Date().toISOString(),
            },
          ],
        },
      },
    });
    render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>
    );
    expect(await screen.findByText('Payment Service')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /new project/i }));
    expect(screen.getByText(/create new project/i)).toBeInTheDocument();
  });

  it('strips secret values completely during ConfigImportPage preview & submit', async () => {
    const user = userEvent.setup();
    mockGet.mockImplementation((url) => {
      if (url.includes('/environments/')) {
        return Promise.resolve({
          data: {
            data: {
              environment: { _id: 'env1', name: 'Production', projectId: 'p1', projectName: 'Payments' },
            },
          },
        });
      }
      return Promise.resolve({
        data: { data: { rules: [{ key: 'API_KEY', expectedType: 'string', enabled: true }] } },
      });
    });
    mockPost.mockResolvedValue({ data: { message: 'Imported!' } });

    render(
      <MemoryRouter initialEntries={['/environments/env1/import']}>
        <Routes>
          <Route path="/environments/:environmentId/import" element={<ConfigImportPage />} />
          <Route path="/environments/:environmentId" element={<div>Env Detail</div>} />
        </Routes>
      </MemoryRouter>
    );

    const textarea = await screen.findByPlaceholderText(/NODE_ENV=production/i);
    await user.type(textarea, 'API_KEY=ULTRA_PRIVATE_SECRET_VALUE_999');
    await user.click(screen.getByRole('button', { name: /parse & preview metadata/i }));

    expect(await screen.findByText(/sanitized metadata preview/i)).toBeInTheDocument();
    expect(screen.queryByText(/ULTRA_PRIVATE_SECRET_VALUE_999/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm & save metadata/i }));

    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
    const sentPayload = JSON.stringify(mockPost.mock.calls[0][1]);
    expect(sentPayload).not.toContain('ULTRA_PRIVATE_SECRET_VALUE_999');
    expect(mockPost.mock.calls[0][1].metadata[0]).not.toHaveProperty('value');
  });

  it('renders ComparePage matrix and filters only differences', async () => {
    const user = userEvent.setup();
    mockGet.mockImplementation((url) => {
      if (url === '/projects') {
        return Promise.resolve({ data: { data: { projects: [{ _id: 'p1', name: 'Core API' }] } } });
      }
      return Promise.resolve({
        data: {
          data: {
            environments: [
              { _id: 'e1', name: 'Dev' },
              { _id: 'e2', name: 'Prod' },
            ],
          },
        },
      });
    });
    mockPost.mockResolvedValue({
      data: {
        data: {
          project: { _id: 'p1', name: 'Core API' },
          environments: [
            { _id: 'e1', name: 'Dev', lastStatus: 'READY', isStale: false },
            { _id: 'e2', name: 'Prod', lastStatus: 'BLOCKED', isStale: false },
          ],
          rows: [
            {
              key: 'SHARED_KEY',
              required: true,
              expectedType: 'string',
              hasDrift: false,
              hasCritical: false,
              hasMissing: false,
              cells: {
                e1: { code: 'VALID', label: 'Valid' },
                e2: { code: 'VALID', label: 'Valid' },
              },
            },
            {
              key: 'JWT_SECRET',
              required: true,
              expectedType: 'string',
              hasDrift: true,
              hasCritical: true,
              hasMissing: true,
              cells: {
                e1: { code: 'VALID', label: 'Valid' },
                e2: { code: 'MISSING_REQUIRED', label: 'Missing' },
              },
            },
          ],
          typoSuggestions: [],
          summary: { totalKeys: 2, driftCount: 1, missingCount: 1, criticalCount: 1, typoCount: 0 },
          algorithmNotes: { comparisonComplexity: 'O(n + m)', privacyNote: 'Metadata only' },
        },
      },
    });

    render(
      <MemoryRouter>
        <ComparePage />
      </MemoryRouter>
    );

    expect(await screen.findByText('SHARED_KEY')).toBeInTheDocument();
    expect(screen.getByText('JWT_SECRET')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /only differences/i }));
    expect(screen.queryByText('SHARED_KEY')).not.toBeInTheDocument();
    expect(screen.getByText('JWT_SECRET')).toBeInTheDocument();
  });
});

