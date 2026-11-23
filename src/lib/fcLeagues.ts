export interface FcLeague {
  code: string;
  name: string;
  shortName: string;
  region: 'Europe' | 'Asia & South Asia' | 'Americas' | 'Africa' | 'International';
  country: string;
  isUnofficial?: boolean;
  logoFile: string;
}

export const LEAGUE_REGION_FILTERS = [
  'ALL',
  'Official Leagues',
  'Unofficial Leagues',
  'Europe',
  'Asia & South Asia',
  'Americas',
  'Africa',
  'International'
] as const;

/**
 * Official EA SPORTS FC Mobile Licensed Football Leagues & Competitions
 * Exclusive for Publisher / Tournament Host profiles.
 */
export const FC_MOBILE_OFFICIAL_LEAGUES: FcLeague[] = [
  // UEFA Major Competitions (Licensed in FC Mobile)
  {
    code: 'LGE_UCL',
    name: 'UEFA Champions League',
    shortName: 'UCL',
    region: 'Europe',
    country: 'Europe • UEFA',
    logoFile: 'leagues/ucl.png'
  },
  {
    code: 'LGE_UEL',
    name: 'UEFA Europa League',
    shortName: 'UEL',
    region: 'Europe',
    country: 'Europe • UEFA',
    logoFile: 'leagues/uel.png'
  },
  {
    code: 'LGE_UECL',
    name: 'UEFA Conference League',
    shortName: 'UECL',
    region: 'Europe',
    country: 'Europe • UEFA',
    logoFile: 'leagues/uecl.png'
  },

  // Top 5 European Licensed Leagues
  {
    code: 'LGE_EPL',
    name: 'Premier League',
    shortName: 'EPL',
    region: 'Europe',
    country: 'England',
    logoFile: 'leagues/premier_league.png'
  },
  {
    code: 'LGE_LALIGA',
    name: 'LALIGA EA SPORTS',
    shortName: 'LALIGA',
    region: 'Europe',
    country: 'Spain',
    logoFile: 'leagues/laliga.png'
  },
  {
    code: 'LGE_BUN',
    name: 'Bundesliga',
    shortName: 'BUN',
    region: 'Europe',
    country: 'Germany',
    logoFile: 'leagues/bundesliga.png'
  },
  {
    code: 'LGE_SERIEA',
    name: 'Serie A Enilive',
    shortName: 'SERIE A',
    region: 'Europe',
    country: 'Italy',
    logoFile: 'leagues/serie_a.png'
  },
  {
    code: 'LGE_LIGUE1',
    name: "Ligue 1 McDonald's",
    shortName: 'L1',
    region: 'Europe',
    country: 'France',
    logoFile: 'leagues/ligue_1.png'
  },

  // Other Licensed European Leagues
  {
    code: 'LGE_EFL',
    name: 'EFL Championship',
    shortName: 'EFL',
    region: 'Europe',
    country: 'England',
    logoFile: 'leagues/efl_championship.png'
  },
  {
    code: 'LGE_LPOR',
    name: 'Liga Portugal Betclic',
    shortName: 'LPOR',
    region: 'Europe',
    country: 'Portugal',
    logoFile: 'leagues/liga_portugal.png'
  },
  {
    code: 'LGE_ERE',
    name: 'Eredivisie',
    shortName: 'ERE',
    region: 'Europe',
    country: 'Netherlands',
    logoFile: 'leagues/eredivisie.png'
  },
  {
    code: 'LGE_SUPERLIG',
    name: 'Trendyol Süper Lig',
    shortName: 'TSL',
    region: 'Europe',
    country: 'Türkiye',
    logoFile: 'leagues/super_lig.png'
  },
  {
    code: 'LGE_SPFL',
    name: 'Scottish Premiership',
    shortName: 'SPFL',
    region: 'Europe',
    country: 'Scotland',
    logoFile: 'leagues/scottish_premiership.png'
  },
  {
    code: 'LGE_JUPILER',
    name: 'Jupiler Pro League',
    shortName: 'JPL',
    region: 'Europe',
    country: 'Belgium',
    logoFile: 'leagues/jupiler_pro_league.png'
  },
  {
    code: 'LGE_SWISS',
    name: 'Swiss Super League',
    shortName: 'SSL',
    region: 'Europe',
    country: 'Switzerland',
    logoFile: 'leagues/swiss_super_league.png'
  },
  {
    code: 'LGE_AUSBUN',
    name: 'Österreichische Bundesliga',
    shortName: 'OBUN',
    region: 'Europe',
    country: 'Austria',
    logoFile: 'leagues/austrian_bundesliga.png'
  },
  {
    code: 'LGE_DANISH',
    name: '3F Superliga',
    shortName: '3F',
    region: 'Europe',
    country: 'Denmark',
    logoFile: 'leagues/danish_superliga.png'
  },
  {
    code: 'LGE_NORWAY',
    name: 'Eliteserien',
    shortName: 'ELI',
    region: 'Europe',
    country: 'Norway',
    logoFile: 'leagues/eliteserien.png'
  },
  {
    code: 'LGE_SWEDEN',
    name: 'Allsvenskan',
    shortName: 'ALLS',
    region: 'Europe',
    country: 'Sweden',
    logoFile: 'leagues/allsvenskan.png'
  },
  {
    code: 'LGE_POLAND',
    name: 'PKO BP Ekstraklasa',
    shortName: 'EKS',
    region: 'Europe',
    country: 'Poland',
    logoFile: 'leagues/ekstraklasa.png'
  },
  {
    code: 'LGE_ROMANIA',
    name: 'SuperLiga Romania',
    shortName: 'SLR',
    region: 'Europe',
    country: 'Romania',
    logoFile: 'leagues/superliga_romania.png'
  },

  // Americas, Middle East & Asia Licensed in FC Mobile
  {
    code: 'LGE_MLS',
    name: 'Major League Soccer',
    shortName: 'MLS',
    region: 'Americas',
    country: 'USA & Canada',
    logoFile: 'leagues/mls.png'
  },
  {
    code: 'LGE_LIB',
    name: 'CONMEBOL Libertadores',
    shortName: 'LIB',
    region: 'Americas',
    country: 'South America',
    logoFile: 'leagues/libertadores.png'
  },
  {
    code: 'LGE_SUD',
    name: 'CONMEBOL Sudamericana',
    shortName: 'SUD',
    region: 'Americas',
    country: 'South America',
    logoFile: 'leagues/sudamericana.png'
  },
  {
    code: 'LGE_LPF',
    name: 'Liga Profesional Argentina',
    shortName: 'LPF',
    region: 'Americas',
    country: 'Argentina',
    logoFile: 'leagues/liga_argentina.png'
  },
  {
    code: 'LGE_RSL',
    name: 'Roshn Saudi League',
    shortName: 'RSL',
    region: 'Asia & South Asia',
    country: 'Saudi Arabia',
    logoFile: 'leagues/roshn_saudi_league.png'
  },
  {
    code: 'LGE_ISL',
    name: 'Indian Super League',
    shortName: 'ISL',
    region: 'Asia & South Asia',
    country: 'India',
    logoFile: 'leagues/indian_super_league.png'
  },
  {
    code: 'LGE_KLEAGUE',
    name: 'K League 1',
    shortName: 'KL1',
    region: 'Asia & South Asia',
    country: 'South Korea',
    logoFile: 'leagues/k_league_1.png'
  },
  {
    code: 'LGE_CSL',
    name: 'Chinese Super League',
    shortName: 'CSL',
    region: 'Asia & South Asia',
    country: 'China',
    logoFile: 'leagues/chinese_super_league.png'
  },
  {
    code: 'LGE_ALEAGUE',
    name: 'A-League Men',
    shortName: 'ALM',
    region: 'Asia & South Asia',
    country: 'Australia',
    logoFile: 'leagues/a_league.png'
  }
];

/**
 * Unofficial World, Regional & International Football Leagues
 * Exclusive for Publisher / Tournament Host profiles.
 */
export const FC_MOBILE_UNOFFICIAL_LEAGUES: FcLeague[] = [
  // South Asia & Asia
  {
    code: 'LGE_BPL_BD',
    name: 'Bangladesh Football League',
    shortName: 'BPL',
    region: 'Asia & South Asia',
    country: 'Bangladesh',
    isUnofficial: true,
    logoFile: 'leagues/bangladesh_premier_league.png'
  },
  {
    code: 'LGE_ILEAGUE',
    name: 'I-League',
    shortName: 'ILG',
    region: 'Asia & South Asia',
    country: 'India',
    isUnofficial: true,
    logoFile: 'leagues/i_league.png'
  },
  {
    code: 'LGE_SAFF',
    name: 'SAFF Championship',
    shortName: 'SAFF',
    region: 'Asia & South Asia',
    country: 'South Asia',
    isUnofficial: true,
    logoFile: 'leagues/saff_championship.png'
  },
  {
    code: 'LGE_LIGA1_ID',
    name: 'BRI Liga 1 Indonesia',
    shortName: 'LIGA 1',
    region: 'Asia & South Asia',
    country: 'Indonesia',
    isUnofficial: true,
    logoFile: 'leagues/liga_1_indonesia.png'
  },
  {
    code: 'LGE_MFL',
    name: 'Malaysia Super League',
    shortName: 'MFL',
    region: 'Asia & South Asia',
    country: 'Malaysia',
    isUnofficial: true,
    logoFile: 'leagues/malaysia_super_league.png'
  },
  {
    code: 'LGE_J1',
    name: 'Meiji Yasuda J1 League',
    shortName: 'J1',
    region: 'Asia & South Asia',
    country: 'Japan',
    isUnofficial: true,
    logoFile: 'leagues/j1_league.png'
  },
  {
    code: 'LGE_THAI1',
    name: 'Thai League 1',
    shortName: 'T1',
    region: 'Asia & South Asia',
    country: 'Thailand',
    isUnofficial: true,
    logoFile: 'leagues/thai_league_1.png'
  },
  {
    code: 'LGE_VLEAGUE',
    name: 'V.League 1',
    shortName: 'VL1',
    region: 'Asia & South Asia',
    country: 'Vietnam',
    isUnofficial: true,
    logoFile: 'leagues/v_league_1.png'
  },
  {
    code: 'LGE_SPL_SG',
    name: 'Singapore Premier League',
    shortName: 'SPL',
    region: 'Asia & South Asia',
    country: 'Singapore',
    isUnofficial: true,
    logoFile: 'leagues/singapore_premier_league.png'
  },
  {
    code: 'LGE_QSL',
    name: 'Qatar Stars League',
    shortName: 'QSL',
    region: 'Asia & South Asia',
    country: 'Qatar',
    isUnofficial: true,
    logoFile: 'leagues/qatar_stars_league.png'
  },
  {
    code: 'LGE_UAEPL',
    name: 'UAE Pro League',
    shortName: 'UPL',
    region: 'Asia & South Asia',
    country: 'UAE',
    isUnofficial: true,
    logoFile: 'leagues/uae_pro_league.png'
  },
  {
    code: 'LGE_AFC_CL',
    name: 'AFC Champions League Elite',
    shortName: 'ACLE',
    region: 'Asia & South Asia',
    country: 'Asia • AFC',
    isUnofficial: true,
    logoFile: 'leagues/afc_champions_league.png'
  },

  // Americas
  {
    code: 'LGE_BRASILEIRAO',
    name: 'Brasileirão Série A',
    shortName: 'BRA',
    region: 'Americas',
    country: 'Brazil',
    isUnofficial: true,
    logoFile: 'leagues/brasileirao.png'
  },
  {
    code: 'LGE_LIGAMX',
    name: 'Liga BBVA MX',
    shortName: 'LMX',
    region: 'Americas',
    country: 'Mexico',
    isUnofficial: true,
    logoFile: 'leagues/liga_mx.png'
  },
  {
    code: 'LGE_CONCACAF_CC',
    name: 'CONCACAF Champions Cup',
    shortName: 'CCC',
    region: 'Americas',
    country: 'North America',
    isUnofficial: true,
    logoFile: 'leagues/concacaf_champions_cup.png'
  },

  // Africa
  {
    code: 'LGE_CAF_CL',
    name: 'CAF Champions League',
    shortName: 'CAFCL',
    region: 'Africa',
    country: 'Africa • CAF',
    isUnofficial: true,
    logoFile: 'leagues/caf_champions_league.png'
  },
  {
    code: 'LGE_EGYPTPL',
    name: 'Egyptian Premier League',
    shortName: 'EPL-EG',
    region: 'Africa',
    country: 'Egypt',
    isUnofficial: true,
    logoFile: 'leagues/egyptian_premier_league.png'
  },
  {
    code: 'LGE_PSL_ZA',
    name: 'Betway Premiership',
    shortName: 'PSL',
    region: 'Africa',
    country: 'South Africa',
    isUnofficial: true,
    logoFile: 'leagues/south_african_psl.png'
  },
  {
    code: 'LGE_BOTOLA',
    name: 'Botola Pro',
    shortName: 'BOT',
    region: 'Africa',
    country: 'Morocco',
    isUnofficial: true,
    logoFile: 'leagues/botola_pro.png'
  },

  // Unofficial European Leagues
  {
    code: 'LGE_SUPER_GR',
    name: 'Super League Greece',
    shortName: 'SLG',
    region: 'Europe',
    country: 'Greece',
    isUnofficial: true,
    logoFile: 'leagues/super_league_greece.png'
  },
  {
    code: 'LGE_RPL',
    name: 'Russian Premier League',
    shortName: 'RPL',
    region: 'Europe',
    country: 'Russia',
    isUnofficial: true,
    logoFile: 'leagues/russian_premier_league.png'
  },
  {
    code: 'LGE_UPL',
    name: 'Ukrainian Premier League',
    shortName: 'UPL',
    region: 'Europe',
    country: 'Ukraine',
    isUnofficial: true,
    logoFile: 'leagues/ukrainian_premier_league.png'
  },
  {
    code: 'LGE_HNL',
    name: 'SuperSport HNL',
    shortName: 'HNL',
    region: 'Europe',
    country: 'Croatia',
    isUnofficial: true,
    logoFile: 'leagues/hnl_croatia.png'
  },

  // International Major Competitions
  {
    code: 'LGE_FIFA_WC',
    name: 'FIFA World Cup',
    shortName: 'WC',
    region: 'International',
    country: 'Global • FIFA',
    isUnofficial: true,
    logoFile: 'leagues/fifa_world_cup.png'
  },
  {
    code: 'LGE_EURO',
    name: 'UEFA Euro',
    shortName: 'EURO',
    region: 'International',
    country: 'Europe • UEFA',
    isUnofficial: true,
    logoFile: 'leagues/uefa_euro.png'
  },
  {
    code: 'LGE_COPA',
    name: 'CONMEBOL Copa América',
    shortName: 'COPA',
    region: 'International',
    country: 'South America',
    isUnofficial: true,
    logoFile: 'leagues/copa_america.png'
  },
  {
    code: 'LGE_AFCON',
    name: 'Africa Cup of Nations',
    shortName: 'AFCON',
    region: 'International',
    country: 'Africa • CAF',
    isUnofficial: true,
    logoFile: 'leagues/afcon.png'
  },
  {
    code: 'LGE_ASIAN_CUP',
    name: 'AFC Asian Cup',
    shortName: 'ACUP',
    region: 'International',
    country: 'Asia • AFC',
    isUnofficial: true,
    logoFile: 'leagues/afc_asian_cup.png'
  }
];

export const FC_PUBLISHER_LEAGUES: FcLeague[] = [
  ...FC_MOBILE_OFFICIAL_LEAGUES,
  ...FC_MOBILE_UNOFFICIAL_LEAGUES
];

const LEAGUE_MAP = new Map<string, FcLeague>(
  FC_PUBLISHER_LEAGUES.map((league) => [league.code.toUpperCase(), league])
);

export function isLeagueCode(code?: string | null): boolean {
  if (!code || typeof code !== 'string') return false;
  return LEAGUE_MAP.has(code.trim().toUpperCase());
}

export function getLeagueByCode(code?: string | null): FcLeague | null {
  if (!code || typeof code !== 'string') return null;
  return LEAGUE_MAP.get(code.trim().toUpperCase()) || null;
}

export function getLeagueLogoUrl(code?: string | null): string | null {
  const league = getLeagueByCode(code);
  if (!league) return null;
  const baseUrl =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.BASE_URL
      ? (import.meta as any).env.BASE_URL
      : '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}${league.logoFile}`;
}
