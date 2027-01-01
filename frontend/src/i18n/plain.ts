/**
 * Plain-language English & Telugu dictionary for Bus Co-Pilot.
 * Every Telugu translation is marked for native-speaker review.
 */

import type { Lang } from '../lib/i18n';

export const PLAIN_EN = {
  // Modules
  moduleRouteEngine: 'Route Engine',
  moduleRouteEngineDesc: 'Vijayawada GTFS routes, maps, live crowding, and traffic trip times.',
  moduleFleetHealth: 'Fleet Health',
  moduleFleetHealthDesc: 'Bus readiness, engine risk, tyres, diesel, oil changes, and job cards.',

  // Roles
  chooseRoleTitle: 'Who are you today?',
  chooseRoleSubtitle: 'Pick a module above or choose your role below.',
  prototypeNoLoginNote: '',
  roleDriver: 'Driver',
  roleDriverDesc: 'Report a puncture, engine issue, or roadside problem in a few taps.',
  roleMechanic: 'Mechanic',
  roleMechanicDesc: 'See buses to check today, open job cards, and inspect tyres.',
  roleManager: 'Manager',
  roleManagerDesc: 'View fleet summary, incidents, routes, and approve backup bus dispatch.',
  roleRoutePlanner: 'Route Planner',
  roleRoutePlannerDesc: 'Review route coverage, stop suggestions, and network change decisions.',
  changeRole: 'Change role',
  technicalTeam: 'Model Performance & Governance',

  // Navigation
  navToday: 'Today',
  navFleetHealth: 'Fleet Health',
  navHome: 'Home',
  navReport: 'Report',
  navBusesToCheck: 'Buses to check',
  navAllBuses: 'All buses',
  navRoutes: 'Routes',
  navIncidents: 'Incidents',
  navOpenIncidents: 'Open incidents',
  navReports: 'Reports',
  navModelResults: 'Model results',
  navGovernance: 'Governance',
  navJobCards: 'Job Cards',
  navSummary: 'Summary',
  navHelp: 'Help',

  // Routes page
  routesTitle: 'Routes & Network',
  routesSubtitle: 'Synced OpenStreetMap coverage, 331 Vijayawada GTFS routes, live crowding, and traffic-aware trip times.',
  routesTabWith: 'Routes with buses',
  routesTabWithout: 'Routes without buses',
  routesTabGtfs: 'All 331 GTFS routes',
  exportAccepted: 'Export accepted',
  livePassengersTitle: 'Live Passenger Load (Anonymous APC/ETM)',
  livePassengersSubtitle: 'Real-time occupancy counts tied to stops and peak hours. No personal data stored.',
  gtfsNetworkTitle: 'Vijayawada GTFS Network',
  timeOfDay: 'Time of day',
  weekday: 'Weekday',
  weekend: 'Weekend',
  seatsAvailable: 'Seats available',
  busy: 'Busy',
  full: 'Full',
  overcrowded: 'Overcrowded',
  freeFlow: 'Free flow',
  moderateTraffic: 'Moderate traffic',
  heavyTraffic: 'Heavy traffic',

  // Plain-language replacements
  breakdownChance: 'Breakdown chance',
  usualLevel: "this bus's usual level",
  whyFlagged: 'Why this bus is flagged',
  busesToCheckToday: 'Buses to check today',
  riskHigh: 'Needs attention today',
  riskMedium: 'Keep an eye on it',
  riskLow: 'Good',
  allBands: 'All',
  pendingVerification: 'Still checking (need 7 more days)',
  exportCsv: 'Download bus list (CSV spreadsheet)',

  // Help
  helpTitle: 'Help & Guide',
  helpSubtitle: 'Simple guide to colours, icons, and short words used in Bus Co-Pilot.',
  helpTyreLegendTitle: 'Short tyre & measurement words explained',
  helpStatusLegendTitle: 'What each status icon means',
};

// needs native-speaker review
export const PLAIN_TE: typeof PLAIN_EN = {
  // Modules
  moduleRouteEngine: 'రూట్ ఇంజిన్', // needs native-speaker review
  moduleRouteEngineDesc: 'విజయవాడ GTFS రూట్లు, మ్యాప్, లైవ్ ప్రయాణీకుల రద్దీ మరియు ట్రాఫిక్ సమయాలు.', // needs native-speaker review
  moduleFleetHealth: 'ఫ్లీట్ హెల్త్', // needs native-speaker review
  moduleFleetHealthDesc: 'బస్సు ఆరోగ్యం, ఇంజిన్ రిస్క్, టైర్లు, డీజిల్, ఆయిల్ మార్పు మరియు జాబ్ కార్డులు.', // needs native-speaker review

  // Roles
  chooseRoleTitle: 'ఈరోజు మీరు ఎవరు?', // needs native-speaker review
  chooseRoleSubtitle: 'పైన ఉన్న మాడ్యూల్ ఎంచుకోండి లేదా మీ పాత్రను ఎంచుకోండి.', // needs native-speaker review
  prototypeNoLoginNote: '',
  roleDriver: 'డ్రైవర్', // needs native-speaker review
  roleDriverDesc: 'టైర్ పంక్చర్, ఇంజిన్ సమస్య లేదా రోడ్డుపై సమస్యను త్వరగా నివేదించండి.', // needs native-speaker review
  roleMechanic: 'మెకానిక్', // needs native-speaker review
  roleMechanicDesc: 'ఈరోజు తనిఖీ చేయాల్సిన బస్సులు, జాబ్ కార్డులు మరియు టైర్లను చూడండి.', // needs native-speaker review
  roleManager: 'మేనేజర్', // needs native-speaker review
  roleManagerDesc: 'ఫ్లీట్ సారాంశం, సంఘటనలు, రూట్లు మరియు బ్యాకప్ బస్సుల ఆమోదం.', // needs native-speaker review
  roleRoutePlanner: 'రూట్ ప్లానర్', // needs native-speaker review
  roleRoutePlannerDesc: 'రూట్ కవరేజ్, కొత్త స్టాప్ సూచనలు మరియు నెట్‌వర్క్ మార్పులను సమీక్షించండి.', // needs native-speaker review
  changeRole: 'పాత్ర మార్చండి', // needs native-speaker review
  technicalTeam: 'మోడల్ పనితీరు & గవర్నెన్స్', // needs native-speaker review

  // Navigation
  navToday: 'ఈరోజు', // needs native-speaker review
  navFleetHealth: 'ఫ్లీట్ హెల్త్', // needs native-speaker review
  navHome: 'హోమ్', // needs native-speaker review
  navReport: 'నివేదించండి', // needs native-speaker review
  navBusesToCheck: 'తనిఖీ చేయాల్సిన బస్సులు', // needs native-speaker review
  navAllBuses: 'అన్ని బస్సులు', // needs native-speaker review
  navRoutes: 'రూట్లు', // needs native-speaker review
  navIncidents: 'సంఘటనలు', // needs native-speaker review
  navOpenIncidents: 'తెరిచిన సంఘటనలు', // needs native-speaker review
  navReports: 'నివేదికలు', // needs native-speaker review
  navModelResults: 'మోడల్ ఫలితాలు', // needs native-speaker review
  navGovernance: 'గవర్నెన్స్', // needs native-speaker review
  navJobCards: 'జాబ్ కార్డులు', // needs native-speaker review
  navSummary: 'సారాంశం', // needs native-speaker review
  navHelp: 'సహాయం', // needs native-speaker review

  // Routes page
  routesTitle: 'రూట్లు & నెట్‌వర్క్', // needs native-speaker review
  routesSubtitle: 'ఓపెన్‌స్ట్రీట్‌మ్యాప్, 331 విజయవాడ GTFS రూట్లు, లైవ్ రద్దీ మరియు ట్రాఫిక్ సమయాలు.', // needs native-speaker review
  routesTabWith: 'బస్సులు ఉన్న రూట్లు', // needs native-speaker review
  routesTabWithout: 'బస్సులు లేని ప్రాంతాలు', // needs native-speaker review
  routesTabGtfs: 'అన్ని 331 GTFS రూట్లు', // needs native-speaker review
  exportAccepted: 'ఆమోదించినవి డౌన్‌లోడ్', // needs native-speaker review
  livePassengersTitle: 'లైవ్ ప్రయాణీకుల రద్దీ (అనామక APC/ETM)', // needs native-speaker review
  livePassengersSubtitle: 'స్టాప్‌లు మరియు పీక్ సమయాల ఆధారంగా ప్రయాణీకుల సంఖ్య. వ్యక్తిగత డేటా లేదు.', // needs native-speaker review
  gtfsNetworkTitle: 'విజయవాడ GTFS నెట్‌వర్క్', // needs native-speaker review
  timeOfDay: 'రోజులోని సమయం', // needs native-speaker review
  weekday: 'పనిదినం', // needs native-speaker review
  weekend: 'వారాంతం', // needs native-speaker review
  seatsAvailable: 'సీట్లు అందుబాటులో ఉన్నాయి', // needs native-speaker review
  busy: 'రద్దీగా ఉంది', // needs native-speaker review
  full: 'పూర్తిగా నిండింది', // needs native-speaker review
  overcrowded: 'అధిక రద్దీ', // needs native-speaker review
  freeFlow: 'ట్రాఫిక్ తక్కువ', // needs native-speaker review
  moderateTraffic: 'మధ్యస్థ ట్రాఫిక్', // needs native-speaker review
  heavyTraffic: 'భారీ ట్రాఫిక్', // needs native-speaker review

  // Plain-language replacements
  breakdownChance: 'చెడిపోయే అవకాశం', // needs native-speaker review
  usualLevel: 'ఈ బస్సు సాధారణ స్థాయి', // needs native-speaker review
  whyFlagged: 'ఈ బస్సు ఎందుకు చూపబడింది', // needs native-speaker review
  busesToCheckToday: 'ఈరోజు తనిఖీ చేయాల్సిన బస్సులు', // needs native-speaker review
  riskHigh: 'ఈరోజు శ్రద్ధ అవసరం', // needs native-speaker review
  riskMedium: 'గమనిస్తూ ఉండండి', // needs native-speaker review
  riskLow: 'బాగుంది', // needs native-speaker review
  allBands: 'అన్నీ', // needs native-speaker review
  pendingVerification: 'ఇంకా నిర్ధారించబడుతోంది (7 రోజులు)', // needs native-speaker review
  exportCsv: 'బస్సుల జాబితా డౌన్‌లోడ్ (CSV)', // needs native-speaker review

  // Help
  helpTitle: 'సహాయం & మార్గదర్శి', // needs native-speaker review
  helpSubtitle: 'బస్ కో-పైలట్‌లోని రంగులు, చిహ్నాలు మరియు పదాల సులభ వివరణ.', // needs native-speaker review
  helpTyreLegendTitle: 'టైర్ మరియు కొలత సంక్షిప్త పదాలు', // needs native-speaker review
  helpStatusLegendTitle: 'ప్రతి స్థితి చిహ్నం అర్థం', // needs native-speaker review
};

export const PLAIN: Record<Lang, typeof PLAIN_EN> = {
  en: PLAIN_EN,
  te: PLAIN_TE,
};

export const ABBREVIATION_GUIDE: { abbr: string; meaning: string }[] = [
  { abbr: 'FL', meaning: 'Front Left tyre' },
  { abbr: 'FR', meaning: 'Front Right tyre' },
  { abbr: 'RLO / RL-Outer', meaning: 'Rear Left Outer tyre' },
  { abbr: 'RLI / RL-Inner', meaning: 'Rear Left Inner tyre' },
  { abbr: 'RRI / RR-Inner', meaning: 'Rear Right Inner tyre' },
  { abbr: 'RRO / RR-Outer', meaning: 'Rear Right Outer tyre' },
  { abbr: 'kPa', meaning: 'Kilopascal — unit for air pressure and oil pressure' },
  { abbr: '°C', meaning: 'Degrees Celsius — engine coolant temperature' },
  { abbr: 'V', meaning: 'Volts — battery electrical charge' },
  { abbr: 'GPS', meaning: 'Global Positioning System — bus location ping' },
  { abbr: 'GTFS', meaning: 'General Transit Feed Specification — routes, stops & timings' },
  { abbr: 'CSV', meaning: 'Spreadsheet file that opens in Excel or Google Sheets' },
];
