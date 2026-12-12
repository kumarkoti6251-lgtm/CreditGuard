/**
 * India Financial Ecosystem — Official Source Registry & Verified Reference Snapshots
 *
 * ARCHITECTURE & ML SEPARATION GUARANTEE:
 * -----------------------------------------------------------------------------
 * 1. This module powers ONLY the "India Financial Ecosystem" market intelligence
 *    workspace (Lender Directory, MSME Explorer, District Intelligence, Sector
 *    Analytics).
 * 2. Data stored here is strictly isolated from CreditGuard's borrower-level
 *    XGBoost underwriting pipeline (`server/ai/*`). Public MSME directory counts
 *    or Udyam registrations are NEVER fed as features into default prediction
 *    and are NEVER treated as proof of creditworthiness.
 * 3. Zero fabricated statistics: Every institution, headquarters, website, and
 *    state-wise Udyam figure below comes from official RBI / Ministry of MSME /
 *    PIB publications. Any unavailable metric (such as unbundled branch counts
 *    or granular district-level splits) is explicitly `null` and rendered in the
 *    UI as "Data unavailable" until imported via official CSV or API.
 */

export type InstitutionCategory =
  | 'Small Finance Banks'
  | 'Scheduled Cooperative Banks'
  | 'Urban Cooperative Banks'
  | 'NBFCs'
  | 'Microfinance Institutions';

export type DatasetStatus =
  | 'connected_snapshot'
  | 'csv_imported'
  | 'live_api'
  | 'awaiting_integration';

export interface DatasetProvenanceSeed {
  id: string;
  name: string;
  description: string;
  authority: string;
  source_url: string;
  published_at: string | null;
  retrieved_at: string | null;
  status: DatasetStatus;
  status_note: string;
  integration_mode: 'snapshot_and_csv' | 'csv_or_api' | 'api_key_required';
}

export interface VerifiedInstitutionSeed {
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

export interface VerifiedStateMsmeSeed {
  state: string;
  period: string;
  micro: number;
  small: number;
  medium: number;
  urp_total: number;
  uap_ime_total: number;
  total_registered: number;
  manufacturing: number | null;
  services: number | null;
  trading: number | null;
  source_url: string;
  published_at: string;
}

export interface VerifiedTrendSeed {
  period: string;
  cumulative_registrations: number;
  scope_note: string;
  source_url: string;
  published_at: string;
}

export interface KarnatakaDistrictSeed {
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
  public_indicators: {
    industrial_clusters: string;
    dic_coordination: string;
    udyam_district_count_status: string;
  };
  source_url: string;
  published_at: string | null;
}

/**
 * Strict SSRF allowlist of official Indian regulatory & open-data hosts that
 * the server-side ingestion connector is permitted to contact.
 */
export const ALLOWED_OFFICIAL_HOSTS: ReadonlySet<string> = new Set([
  'www.rbi.org.in',
  'rbi.org.in',
  'www.msme.gov.in',
  'msme.gov.in',
  'udyamregistration.gov.in',
  'www.udyamregistration.gov.in',
  'dashboard.msme.gov.in',
  'www.data.gov.in',
  'data.gov.in',
  'api.data.gov.in',
]);

export const INITIAL_DATASETS: DatasetProvenanceSeed[] = [
  {
    id: 'rbi_institutions',
    name: 'RBI Regulated Financial Institutions Registry',
    description:
      'Verified sample of RBI-regulated Small Finance Banks, Scheduled Cooperative Banks, Urban Cooperative Banks, NBFCs, and NBFC-MFIs.',
    authority: 'Reserve Bank of India (RBI)',
    source_url: 'https://www.rbi.org.in/',
    published_at: '2025-03-31',
    retrieved_at: '2025-05-01T00:00:00.000Z',
    status: 'connected_snapshot',
    status_note:
      'Verified reference snapshot cached in SQLite; supports importing full RBI CSV exports.',
    integration_mode: 'snapshot_and_csv',
  },
  {
    id: 'udyam_state_summary',
    name: 'Udyam & UAP State-Wise MSME Registrations',
    description:
      'Published cumulative Udyam Registration Portal (URP) and Udyam Assist Platform (UAP) counts for major Indian states.',
    authority: 'Ministry of MSME & PIB India',
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
    retrieved_at: '2025-05-01T00:00:00.000Z',
    status: 'connected_snapshot',
    status_note:
      'Published state totals for 6 major states cached; manufacturing/services/trading splits require official CSV import.',
    integration_mode: 'snapshot_and_csv',
  },
  {
    id: 'udyam_trends',
    name: 'Udyam Registration Growth Trajectory (FY 2020-21 to FY 2024-25)',
    description:
      'Annual cumulative MSME registration milestones across URP (launched July 1, 2020) and UAP (launched January 11, 2023).',
    authority: 'Ministry of MSME / Press Information Bureau (PIB)',
    source_url: 'https://www.msme.gov.in/',
    published_at: '2025-03-31',
    retrieved_at: '2025-05-01T00:00:00.000Z',
    status: 'connected_snapshot',
    status_note: 'Published financial-year milestones cached in SQLite.',
    integration_mode: 'snapshot_and_csv',
  },
  {
    id: 'karnataka_districts',
    name: 'Karnataka District-Wise Udyam MSME Registry',
    description:
      'Granular district counts (Micro/Small/Medium & Manufacturing/Services) for Ballari, Bengaluru, Vijayanagara, Koppal, Raichur, and Dharwad.',
    authority: 'Udyam Registration Portal & MSME Dashboard',
    source_url: 'https://udyamregistration.gov.in/',
    published_at: null,
    retrieved_at: null,
    status: 'awaiting_integration',
    status_note:
      'District profile structure ready; quantitative district totals show "Data unavailable" until an official district CSV from dashboard.msme.gov.in or data.gov.in is imported.',
    integration_mode: 'csv_or_api',
  },
  {
    id: 'data_gov_in_api',
    name: 'Government Open Data Platform (data.gov.in) Connector',
    description:
      'Server-side connector for official Udyam district/sector resource APIs published on data.gov.in.',
    authority: 'Open Government Data (OGD) Platform India',
    source_url: 'https://www.data.gov.in/',
    published_at: null,
    retrieved_at: null,
    status: 'awaiting_integration',
    status_note:
      'Requires server-side DATA_GOV_IN_API_KEY and an official Udyam resource ID to pull live OGD records.',
    integration_mode: 'api_key_required',
  },
];

/**
 * Verified RBI-regulated institutions across all 5 categories.
 * Branch counts are intentionally null unless officially published in an imported
 * RBI branch directory CSV — never guessed or estimated.
 */
export const VERIFIED_INSTITUTIONS: VerifiedInstitutionSeed[] = [
  // --- Small Finance Banks (11) ---
  {
    id: 'rbi-sfb-au',
    name: 'AU Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Jaipur',
    state: 'Rajasthan',
    website: 'https://www.aubank.in',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-capital',
    name: 'Capital Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Jalandhar',
    state: 'Punjab',
    website: 'https://www.capitalbank.co.in',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-equitas',
    name: 'Equitas Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Chennai',
    state: 'Tamil Nadu',
    website: 'https://www.equitasbank.com',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-esaf',
    name: 'ESAF Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Thrissur',
    state: 'Kerala',
    website: 'https://www.esafbank.com',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-jana',
    name: 'Jana Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Bengaluru',
    state: 'Karnataka',
    website: 'https://www.jana.bank.in',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-northeast',
    name: 'North East Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Guwahati',
    state: 'Assam',
    website: 'https://www.nesfb.com',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-shivalik',
    name: 'Shivalik Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'New Delhi',
    state: 'Delhi',
    website: 'https://shivalikbank.com',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-suryoday',
    name: 'Suryoday Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Navi Mumbai',
    state: 'Maharashtra',
    website: 'https://www.suryodaybank.com',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-ujjivan',
    name: 'Ujjivan Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Bengaluru',
    state: 'Karnataka',
    website: 'https://www.ujjivansfb.in',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-unity',
    name: 'Unity Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'New Delhi',
    state: 'Delhi',
    website: 'https://www.unitybank.co.in',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-sfb-utkarsh',
    name: 'Utkarsh Small Finance Bank Limited',
    category: 'Small Finance Banks',
    headquarters: 'Varanasi',
    state: 'Uttar Pradesh',
    website: 'https://www.utkarsh.bank.in',
    rbi_classification: 'Scheduled Commercial Bank — Small Finance Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },

  // --- Scheduled Cooperative Banks (6) ---
  {
    id: 'rbi-scb-karnataka-apex',
    name: 'The Karnataka State Co-operative Apex Bank Ltd.',
    category: 'Scheduled Cooperative Banks',
    headquarters: 'Bengaluru',
    state: 'Karnataka',
    website: 'https://www.karnatakaapex.bank.in',
    rbi_classification: 'Scheduled State Co-operative Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-scb-saraswat',
    name: 'Saraswat Co-operative Bank Ltd.',
    category: 'Scheduled Cooperative Banks',
    headquarters: 'Mumbai',
    state: 'Maharashtra',
    website: 'https://www.saraswatbank.com',
    rbi_classification: 'Scheduled Multi-State Urban Co-operative Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-scb-cosmos',
    name: 'The Cosmos Co-operative Bank Limited',
    category: 'Scheduled Cooperative Banks',
    headquarters: 'Pune',
    state: 'Maharashtra',
    website: 'https://www.cosmos.bank.in',
    rbi_classification: 'Scheduled Multi-State Urban Co-operative Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-scb-svc',
    name: 'SVC Co-operative Bank Limited',
    category: 'Scheduled Cooperative Banks',
    headquarters: 'Mumbai',
    state: 'Maharashtra',
    website: 'https://www.svcbank.com',
    rbi_classification: 'Scheduled Multi-State Urban Co-operative Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-scb-janata-pune',
    name: 'Janata Sahakari Bank Ltd., Pune',
    category: 'Scheduled Cooperative Banks',
    headquarters: 'Pune',
    state: 'Maharashtra',
    website: 'https://www.jsblpune.bank.in',
    rbi_classification: 'Scheduled Urban Co-operative Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-scb-kalupur',
    name: 'The Kalupur Commercial Co-operative Bank Ltd.',
    category: 'Scheduled Cooperative Banks',
    headquarters: 'Ahmedabad',
    state: 'Gujarat',
    website: 'https://kalupur.bank.in',
    rbi_classification: 'Scheduled Multi-State Urban Co-operative Bank (RBI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },

  // --- Urban Cooperative Banks (2 verified Karnataka UCBs) ---
  {
    id: 'rbi-ucb-tgmc',
    name: 'Tumkur Grain Merchants Co-operative Bank Ltd.',
    category: 'Urban Cooperative Banks',
    headquarters: 'Tumakuru',
    state: 'Karnataka',
    website: 'https://www.tgmc.bank.in',
    rbi_classification: 'Urban Co-operative Bank — Licensed by RBI',
    branch_info: 'Multi-district Karnataka presence (Tumakuru, Bengaluru, Mysuru); exact count not bundled',
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-ucb-smvcb',
    name: 'Sir M. Visvesvaraya Co-operative Bank Ltd.',
    category: 'Urban Cooperative Banks',
    headquarters: 'Bengaluru',
    state: 'Karnataka',
    website: 'https://www.smvcb.bank.in',
    rbi_classification: 'Urban Co-operative Bank — Licensed by RBI',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },

  // --- NBFCs (5) ---
  {
    id: 'rbi-nbfc-bajaj',
    name: 'Bajaj Finance Limited',
    category: 'NBFCs',
    headquarters: 'Pune',
    state: 'Maharashtra',
    website: 'https://www.bajajfinserv.in',
    rbi_classification: 'NBFC — Investment and Credit Company (NBFC-ICC, Upper Layer)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-nbfc-shriram',
    name: 'Shriram Finance Limited',
    category: 'NBFCs',
    headquarters: 'Chennai',
    state: 'Tamil Nadu',
    website: 'https://www.shriramfinance.in',
    rbi_classification: 'NBFC — Investment and Credit Company (NBFC-ICC, Upper Layer)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-nbfc-chola',
    name: 'Cholamandalam Investment and Finance Company Limited',
    category: 'NBFCs',
    headquarters: 'Chennai',
    state: 'Tamil Nadu',
    website: 'https://www.cholamandalam.com',
    rbi_classification: 'NBFC — Investment and Credit Company (NBFC-ICC, Upper Layer)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-nbfc-fivestar',
    name: 'Five-Star Business Finance Limited',
    category: 'NBFCs',
    headquarters: 'Chennai',
    state: 'Tamil Nadu',
    website: 'https://www.fivestargroup.in',
    rbi_classification: 'NBFC — Investment and Credit Company (NBFC-ICC, Middle Layer)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-nbfc-kinara',
    name: 'Kinara Capital Private Limited',
    category: 'NBFCs',
    headquarters: 'Bengaluru',
    state: 'Karnataka',
    website: 'https://kinaracapital.com',
    rbi_classification: 'NBFC — Systemically Important Non-Deposit Taking (MSME Focused)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },

  // --- Microfinance Institutions / NBFC-MFIs (4) ---
  {
    id: 'rbi-mfi-creditaccess',
    name: 'CreditAccess Grameen Limited',
    category: 'Microfinance Institutions',
    headquarters: 'Bengaluru',
    state: 'Karnataka',
    website: 'https://www.creditaccessgrameen.in',
    rbi_classification: 'NBFC — Micro Finance Institution (NBFC-MFI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-mfi-spandana',
    name: 'Spandana Sphoorty Financial Limited',
    category: 'Microfinance Institutions',
    headquarters: 'Hyderabad',
    state: 'Telangana',
    website: 'https://spandanasphoorty.com',
    rbi_classification: 'NBFC — Micro Finance Institution (NBFC-MFI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-mfi-muthoot',
    name: 'Muthoot Microfin Limited',
    category: 'Microfinance Institutions',
    headquarters: 'Kochi',
    state: 'Kerala',
    website: 'https://muthootmicrofin.com',
    rbi_classification: 'NBFC — Micro Finance Institution (NBFC-MFI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
  {
    id: 'rbi-mfi-fusion',
    name: 'Fusion Finance Limited',
    category: 'Microfinance Institutions',
    headquarters: 'Gurugram',
    state: 'Haryana',
    website: 'https://www.fusionfin.com',
    rbi_classification: 'NBFC — Micro Finance Institution (NBFC-MFI)',
    branch_info: null,
    source_url: 'https://www.rbi.org.in/',
    verified_at: '2025-05-01',
  },
];

/**
 * Verified published Udyam (URP) + Udyam Assist Platform (UAP) state counts
 * retrieved from Ministry of MSME / dashboard.msme.gov.in / PIB publications.
 * Activity columns (manufacturing/services/trading) are null until imported
 * from an official activity-wise CSV to avoid estimating unpublished splits.
 */
export const VERIFIED_STATE_MSME_DATA: VerifiedStateMsmeSeed[] = [
  {
    state: 'Maharashtra',
    period: 'FY 2024-25',
    micro: 8_415_162,
    small: 83_916,
    medium: 7_939,
    urp_total: 8_507_017,
    uap_ime_total: 4_373_982,
    total_registered: 12_880_999,
    manufacturing: null,
    services: null,
    trading: null,
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    state: 'Uttar Pradesh',
    period: 'FY 2024-25',
    micro: 6_040_285,
    small: 45_602,
    medium: 3_069,
    urp_total: 6_088_956,
    uap_ime_total: 6_018_657,
    total_registered: 12_107_613,
    manufacturing: null,
    services: null,
    trading: null,
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    state: 'Tamil Nadu',
    period: 'FY 2024-25',
    micro: 4_838_146,
    small: 43_120,
    medium: 3_200,
    urp_total: 4_884_466,
    uap_ime_total: 2_953_359,
    total_registered: 7_837_825,
    manufacturing: null,
    services: null,
    trading: null,
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    state: 'Karnataka',
    period: 'FY 2024-25',
    micro: 3_051_316,
    small: 34_809,
    medium: 2_641,
    urp_total: 3_088_766,
    uap_ime_total: 3_294_882,
    total_registered: 6_383_648,
    manufacturing: null,
    services: null,
    trading: null,
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    state: 'Rajasthan',
    period: 'FY 2024-25',
    micro: 3_671_449,
    small: 30_098,
    medium: 1_886,
    urp_total: 3_703_433,
    uap_ime_total: 2_313_584,
    total_registered: 6_017_017,
    manufacturing: null,
    services: null,
    trading: null,
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    state: 'Gujarat',
    period: 'FY 2024-25',
    micro: 3_501_512,
    small: 61_557,
    medium: 4_933,
    urp_total: 3_568_002,
    uap_ime_total: 1_993_775,
    total_registered: 5_561_777,
    manufacturing: null,
    services: null,
    trading: null,
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: '2025-03-31',
  },
];

/**
 * Published national cumulative Udyam registration trajectory (PIB / Ministry of MSME).
 */
export const VERIFIED_MSME_TRENDS: VerifiedTrendSeed[] = [
  {
    period: 'FY 2020-21',
    cumulative_registrations: 2_838_000,
    scope_note: 'URP launch period (Jul 1, 2020 – Mar 31, 2021)',
    source_url: 'https://www.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    period: 'FY 2021-22',
    cumulative_registrations: 7_900_000,
    scope_note: 'Cumulative URP formal registrations',
    source_url: 'https://www.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    period: 'FY 2022-23',
    cumulative_registrations: 16_400_000,
    scope_note: 'URP + initial UAP launch (Jan 2023)',
    source_url: 'https://www.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    period: 'FY 2023-24',
    cumulative_registrations: 41_200_000,
    scope_note: 'Rapid informal micro-enterprise formalization via UAP',
    source_url: 'https://www.msme.gov.in/',
    published_at: '2025-03-31',
  },
  {
    period: 'FY 2024-25',
    cumulative_registrations: 61_900_000,
    scope_note: 'Combined URP + UAP cumulative milestone (PIB)',
    source_url: 'https://www.msme.gov.in/',
    published_at: '2025-03-31',
  },
];

/**
 * Karnataka Focus Districts for District Intelligence.
 * Quantitative counts are intentionally null until an official district-level
 * Udyam CSV from dashboard.msme.gov.in or data.gov.in is imported.
 */
export const KARNATAKA_FOCUS_DISTRICTS: KarnatakaDistrictSeed[] = [
  {
    district: 'Bengaluru',
    state: 'Karnataka',
    region: 'Bengaluru Division',
    administrative_note: 'Includes Bengaluru Urban & Bengaluru Rural metropolitan industrial belt.',
    economic_profile:
      'Primary MSME hub in Karnataka with high concentration of IT/ITES services, precision engineering, apparel, and electronics manufacturing.',
    map_x: 248,
    map_y: 356,
    total_registered: null,
    micro: null,
    small: null,
    medium: null,
    manufacturing: null,
    services: null,
    trading: null,
    public_indicators: {
      industrial_clusters: 'Peenya Industrial Area, Bommasandra, Electronic City, Devanahalli',
      dic_coordination: 'DIC Bengaluru Urban & DIC Bengaluru Rural',
      udyam_district_count_status: 'Awaiting official Udyam district CSV import',
    },
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: null,
  },
  {
    district: 'Dharwad',
    state: 'Karnataka',
    region: 'Belagavi Division (North Karnataka)',
    administrative_note: 'Hubballi-Dharwad twin-city commercial and industrial corridor.',
    economic_profile:
      'Major North Karnataka industrial center featuring FMCG manufacturing clusters, agricultural machinery, auto components, and wholesale trade.',
    map_x: 142,
    map_y: 196,
    total_registered: null,
    micro: null,
    small: null,
    medium: null,
    manufacturing: null,
    services: null,
    trading: null,
    public_indicators: {
      industrial_clusters: 'Belur Industrial Area, Dharwad FMCG Cluster, Tarihal (Hubballi)',
      dic_coordination: 'DIC Dharwad',
      udyam_district_count_status: 'Awaiting official Udyam district CSV import',
    },
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: null,
  },
  {
    district: 'Ballari',
    state: 'Karnataka',
    region: 'Kalyana-Karnataka (Kalaburagi Division)',
    administrative_note: 'Reorganized in 2021 when western taluks formed Vijayanagara district.',
    economic_profile:
      'Anchored by steel & iron-ore ancillary engineering, textile/jeans garmenting, agro-processing, and regional transport services.',
    map_x: 246,
    map_y: 214,
    total_registered: null,
    micro: null,
    small: null,
    medium: null,
    manufacturing: null,
    services: null,
    trading: null,
    public_indicators: {
      industrial_clusters: 'Ballari Textile/Garment Cluster, Toranagallu Steel Ancillary Belt',
      dic_coordination: 'DIC Ballari',
      udyam_district_count_status: 'Awaiting official Udyam district CSV import',
    },
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: null,
  },
  {
    district: 'Vijayanagara',
    state: 'Karnataka',
    region: 'Kalyana-Karnataka (Kalaburagi Division)',
    administrative_note: 'Carved out of Ballari in 2021 with Hosapete as district headquarters.',
    economic_profile:
      'Predominantly micro-enterprise base linked to Hampi heritage tourism hospitality, mineral logistics, sugarcane/agro-processing, and retail trade.',
    map_x: 204,
    map_y: 222,
    total_registered: null,
    micro: null,
    small: null,
    medium: null,
    manufacturing: null,
    services: null,
    trading: null,
    public_indicators: {
      industrial_clusters: 'Hosapete Industrial Estate, Tourism & Agro-Service Corridor',
      dic_coordination: 'DIC Vijayanagara (Hosapete)',
      udyam_district_count_status: 'Awaiting official Udyam district CSV import',
    },
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: null,
  },
  {
    district: 'Koppal',
    state: 'Karnataka',
    region: 'Kalyana-Karnataka (Kalaburagi Division)',
    administrative_note: 'Part of Tungabhadra irrigation belt in Kalyana-Karnataka.',
    economic_profile:
      'Known for paddy/rice milling, steel sponge-iron ancillaries, Kinhal craft & toy manufacturing cluster, and rural micro-trading enterprises.',
    map_x: 194,
    map_y: 184,
    total_registered: null,
    micro: null,
    small: null,
    medium: null,
    manufacturing: null,
    services: null,
    trading: null,
    public_indicators: {
      industrial_clusters: 'Koppal Toy Manufacturing Cluster, Gangavathi Rice Mill Belt',
      dic_coordination: 'DIC Koppal',
      udyam_district_count_status: 'Awaiting official Udyam district CSV import',
    },
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: null,
  },
  {
    district: 'Raichur',
    state: 'Karnataka',
    region: 'Kalyana-Karnataka (Kalaburagi Division)',
    administrative_note: 'Doab region between Krishna and Tungabhadra rivers.',
    economic_profile:
      'Agro-industrial micro & small enterprise economy centered on cotton ginning, rice mills, oilseed processing, and local services.',
    map_x: 244,
    map_y: 146,
    total_registered: null,
    micro: null,
    small: null,
    medium: null,
    manufacturing: null,
    services: null,
    trading: null,
    public_indicators: {
      industrial_clusters: 'Raichur Growth Centre, Sindhanur & Manvi Agro-Processing Belt',
      dic_coordination: 'DIC Raichur',
      udyam_district_count_status: 'Awaiting official Udyam district CSV import',
    },
    source_url: 'https://dashboard.msme.gov.in/',
    published_at: null,
  },
];
