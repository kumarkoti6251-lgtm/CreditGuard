export type EcosystemDatasetStatus =
  | 'cached_official_snapshot'
  | 'csv_imported'
  | 'live_api'
  | 'awaiting_integration';

export type InstitutionCategory =
  | 'Small Finance Banks'
  | 'Scheduled Cooperative Banks'
  | 'Urban Cooperative Banks'
  | 'NBFCs'
  | 'Microfinance Institutions';

export interface DatasetProvenance {
  id: string;
  name: string;
  description: string;
  authority: string;
  source_url: string;
  published_at: string | null;
  retrieved_at: string | null;
  status: EcosystemDatasetStatus;
  status_note: string;
  integration_mode: string;
  record_count: number;
}

export interface RegulatedInstitution {
  id: string;
  name: string;
  category: InstitutionCategory;
  headquarters: string;
  state: string;
  website: string;
  rbi_classification: string;
  branch_info: string | null;
  source_url: string;
  verified_at: string;
}

export interface MsmeStateRecord {
  state: string;
  period: string;
  micro: number | null;
  small: number | null;
  medium: number | null;
  urp_total: number | null;
  uap_ime_total: number | null;
  total_registered: number | null;
  manufacturing: number | null;
  services: number | null;
  trading: number | null;
  source_url: string;
  published_at: string | null;
}

export interface MsmeTrendRecord {
  period: string;
  cumulative_registrations: number;
  scope_note: string;
  source_url: string;
  published_at: string | null;
}

export interface DistrictPublicIndicators {
  industrial_clusters?: string;
  dic_coordination?: string;
  udyam_district_count_status?: string;
  [key: string]: string | undefined;
}

export interface KarnatakaDistrictRecord {
  district: string;
  state: string;
  region: string;
  administrative_note: string;
  economic_profile: string;
  map_x: number;
  map_y: number;
  total_registered: number | null;
  micro: number | null;
  small: number | null;
  medium: number | null;
  manufacturing: number | null;
  services: number | null;
  trading: number | null;
  public_indicators: DistrictPublicIndicators;
  source_url: string;
  published_at: string | null;
}

export interface EcosystemOverviewResponse {
  datasets: DatasetProvenance[];
  counts: {
    institutions: number;
    states_loaded: number;
    districts_tracked: number;
    districts_with_counts: number;
  };
  ml_separation_notice: string;
}

export interface InstitutionsListResponse {
  institutions: RegulatedInstitution[];
  filters: {
    states: string[];
    categories: string[];
  };
  provenance: DatasetProvenance | null;
}

export interface InstitutionDetailResponse {
  institution: RegulatedInstitution;
  provenance: DatasetProvenance | null;
}

export interface MsmeExplorerResponse {
  summary: {
    total_registered: number | null;
    urp_total: number | null;
    uap_ime_total: number | null;
    micro: number | null;
    small: number | null;
    medium: number | null;
    manufacturing: number | null;
    services: number | null;
    trading: number | null;
    states_included: number;
  };
  states: MsmeStateRecord[];
  districts: KarnatakaDistrictRecord[];
  trends: MsmeTrendRecord[];
  filters: {
    states: string[];
    districts: string[];
    periods: string[];
  };
  provenance: {
    states: DatasetProvenance | null;
    trends: DatasetProvenance | null;
    districts: DatasetProvenance | null;
  };
}

export interface DistrictIntelligenceResponse {
  state: string;
  districts: KarnatakaDistrictRecord[];
  state_benchmark: MsmeStateRecord | null;
  provenance: DatasetProvenance | null;
  state_provenance: DatasetProvenance | null;
}

export interface CsvIngestResponse {
  ingested: boolean;
  dataset_id: string;
  imported_rows: number;
  skipped_rows: number;
  retrieved_at: string;
  published_at: string | null;
  source_url: string;
  status: EcosystemDatasetStatus;
}

export interface DataGovInSyncResponse {
  connected: boolean;
  status: EcosystemDatasetStatus;
  message: string;
  source_url: string;
  retrieved_at: string | null;
  imported_rows: number;
}
