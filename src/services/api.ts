import axios from 'axios';
import type {
  AlertsResponse,
  AssessmentRecord,
  AuthUser,
  BorrowerProfile,
  DashboardSummary,
  EmiPlanResponse,
  FairnessAuditResponse,
  FinTeachModule,
  LanguageCode,
  UserRole,
} from '../types/creditguard';
import type {
  CsvIngestResponse,
  DataGovInSyncResponse,
  DistrictIntelligenceResponse,
  EcosystemOverviewResponse,
  InstitutionDetailResponse,
  InstitutionsListResponse,
  MsmeExplorerResponse,
} from '../types/ecosystem';

// Session token is kept strictly in memory (never localStorage) for security
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

const apiClient = axios.create({
  baseURL: '/api',
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export function extractApiError(err: unknown, fallback = 'Request failed. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const serverMsg = err.response?.data?.error;
    if (typeof serverMsg === 'string' && serverMsg.trim()) return serverMsg;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const authApi = {
  async demoLogin(role: UserRole): Promise<{ token: string; user: AuthUser }> {
    const { data } = await apiClient.post('/auth/demo', { role });
    setAuthToken(data.token);
    return data;
  },
  async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const { data } = await apiClient.post('/auth/login', { email, password });
    setAuthToken(data.token);
    return data;
  },
  async register(payload: {
    email: string;
    password: string;
    fullName: string;
    organization: string;
    role: UserRole;
  }): Promise<{ token: string; user: AuthUser }> {
    const { data } = await apiClient.post('/auth/register', payload);
    setAuthToken(data.token);
    return data;
  },
  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setAuthToken(null);
    }
  },
};

export const underwritingApi = {
  async getDashboardSummary(): Promise<DashboardSummary> {
    const { data } = await apiClient.get('/underwriting/dashboard-summary');
    return data;
  },
  async getBorrowers(search = ''): Promise<BorrowerProfile[]> {
    const { data } = await apiClient.get('/underwriting/borrowers', {
      params: search ? { search } : undefined,
    });
    return data.borrowers;
  },
  async getAssessments(): Promise<AssessmentRecord[]> {
    const { data } = await apiClient.get('/underwriting/assessments');
    return data.assessments;
  },
  async evaluate(
    payload: Partial<BorrowerProfile> & {
      use_fallback_rules?: boolean;
      language?: LanguageCode;
    }
  ): Promise<AssessmentRecord> {
    const { data } = await apiClient.post('/underwriting/evaluate', payload);
    return data.assessment;
  },
  async simulate(
    payload: Partial<BorrowerProfile> & {
      use_fallback_rules?: boolean;
      language?: LanguageCode;
    }
  ): Promise<AssessmentRecord> {
    const { data } = await apiClient.post('/underwriting/simulate', payload);
    return data.simulation;
  },
  async retrainModel(): Promise<{
    retrained: boolean;
    total_rows: number;
    training_samples: number;
    validation_samples: number;
    n_estimators?: number;
    training_duration_ms?: number;
    metrics: DashboardSummary['model_metrics'];
    trained_at: string;
  }> {
    const { data } = await apiClient.post('/underwriting/retrain');
    return data;
  },
};

export const finteachApi = {
  async getModules(lang: LanguageCode): Promise<FinTeachModule[]> {
    const { data } = await apiClient.get('/finteach/modules', { params: { lang } });
    return data.modules;
  },
  async computeEmiPlan(payload: {
    loan_amount_inr: number;
    apr_pct: number;
    tenure_months: number;
    monthly_income_inr: number;
    existing_emi_inr: number;
  }): Promise<EmiPlanResponse> {
    const { data } = await apiClient.post('/finteach/emi-plan', payload);
    return data;
  },
  async askCoach(payload: {
    question: string;
    language: LanguageCode;
    profile_context: {
      monthly_income_inr: number;
      creditguard_score: number;
      projected_dti_pct: number;
      upi_bounce_count_90d: number;
      utility_on_time_pct: number;
    };
  }): Promise<{ language: LanguageCode; answer: string }> {
    const { data } = await apiClient.post('/finteach/coach', payload);
    return data;
  },
};

export const alertsApi = {
  async getAlerts(): Promise<AlertsResponse> {
    const { data } = await apiClient.get('/alerts');
    return data;
  },
  async updateAlert(
    alertId: string,
    status: 'Open' | 'Acknowledged' | 'Restructured' | 'Resolved',
    actionNote?: string
  ): Promise<void> {
    await apiClient.post(`/alerts/${encodeURIComponent(alertId)}/action`, {
      status,
      action_note: actionNote,
    });
  },
  async runScan(): Promise<{ scanned: boolean; newly_flagged: number }> {
    const { data } = await apiClient.post('/alerts/scan');
    return data;
  },
};

export const fairnessApi = {
  async getAudit(riskThreshold = 35): Promise<FairnessAuditResponse> {
    const { data } = await apiClient.get('/fairness/audit', {
      params: { risk_threshold: riskThreshold },
    });
    return data;
  },
};

export interface ChatSessionSummary {
  id: string;
  title: string;
  language: string;
  current_page: string;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRecord {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

export const chatApi = {
  async sendMessage(payload: {
    session_id?: string | null;
    message: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    language: string;
    current_page: string;
    input_mode?: 'text' | 'voice';
  }): Promise<{
    session_id: string;
    session_title: string;
    user_message_id: string;
    model_message_id: string;
    reply: string;
    model: string;
    timestamp: string;
  }> {
    const { data } = await apiClient.post('/chat', payload, { timeout: 30000 });
    return data;
  },
  async transcribeAudio(payload: {
    audio_base64: string;
    mime_type: string;
    preferred_language: string;
  }): Promise<{
    transcript: string;
    detected_language: string | null;
    model: string;
  }> {
    const { data } = await apiClient.post('/chat/transcribe', payload, { timeout: 35000 });
    return data;
  },
  async getSessions(): Promise<ChatSessionSummary[]> {
    const { data } = await apiClient.get('/chat/sessions');
    return data.sessions ?? [];
  },
  async getSession(
    sessionId: string
  ): Promise<{ session: ChatSessionSummary; messages: ChatMessageRecord[] }> {
    const { data } = await apiClient.get(`/chat/sessions/${encodeURIComponent(sessionId)}`);
    return data;
  },
  async deleteSession(sessionId: string): Promise<void> {
    await apiClient.delete(`/chat/sessions/${encodeURIComponent(sessionId)}`);
  },
};

export const ecosystemApi = {
  async getOverview(): Promise<EcosystemOverviewResponse> {
    const { data } = await apiClient.get('/ecosystem/overview');
    return data;
  },
  async getInstitutions(params?: {
    q?: string;
    state?: string;
    category?: string;
  }): Promise<InstitutionsListResponse> {
    const { data } = await apiClient.get('/ecosystem/institutions', { params });
    return data;
  },
  async getInstitutionById(id: string): Promise<InstitutionDetailResponse> {
    const { data } = await apiClient.get(`/ecosystem/institutions/${encodeURIComponent(id)}`);
    return data;
  },
  async getMsmeData(params?: {
    state?: string;
    district?: string;
    period?: string;
  }): Promise<MsmeExplorerResponse> {
    const { data } = await apiClient.get('/ecosystem/msme', { params });
    return data;
  },
  async getDistricts(state = 'Karnataka'): Promise<DistrictIntelligenceResponse> {
    const { data } = await apiClient.get('/ecosystem/districts', { params: { state } });
    return data;
  },
  async ingestCsv(payload: {
    target: 'institutions' | 'msme_states' | 'msme_districts';
    csv_text: string;
    source_url: string;
    published_at?: string;
  }): Promise<CsvIngestResponse> {
    const { data } = await apiClient.post('/ecosystem/ingest/csv', payload);
    return data;
  },
  async syncDataGovIn(resourceId: string): Promise<DataGovInSyncResponse> {
    const { data } = await apiClient.post('/ecosystem/sync/datagovin', {
      resource_id: resourceId,
    });
    return data;
  },
};

