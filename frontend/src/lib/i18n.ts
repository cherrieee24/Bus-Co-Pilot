export type Lang = 'en' | 'te';

export interface Translations {
  skipToMain: string;
  appTitle: string;
  appSubtitle: string;
  amberBanner: string;
  navOverview: string;
  navBuses: string;
  navModel: string;
  navGovernance: string;
  dayLabel: string;
  modeNormal: string;
  modeHighContrast: string;
  modeDark: string;
  riskLow: string;
  riskMedium: string;
  riskHigh: string;
  footerModelVersion: string;
  footerTrainedAt: string;
  footerAccessibility: string;
  footerGovernance: string;
  footerDisclaimer: string;
  a11yTitle: string;
  a11yBody: string;
  closeLabel: string;
}

const EN: Translations = {
  skipToMain: 'Skip to main content',
  appTitle: 'Bus Co-Pilot',
  appSubtitle: 'Public Bus Fleet Health & Route Rationalisation Co-Pilot',
  amberBanner: 'Bus Co-Pilot · Fleet Health & Routes Decision Support',
  navOverview: 'Overview',
  navBuses: 'Buses',
  navModel: 'Model Performance',
  navGovernance: 'Governance',
  dayLabel: 'Day',
  modeNormal: 'Normal',
  modeHighContrast: 'High Contrast',
  modeDark: 'Dark',
  riskLow: 'Routine',
  riskMedium: 'Schedule-II Watchlist',
  riskHigh: 'Priority Docking',
  footerModelVersion: 'Model Version',
  footerTrainedAt: 'Trained At (UTC)',
  footerAccessibility: 'Accessibility Statement',
  footerGovernance: 'Model Governance',
  footerDisclaimer: 'Bus Co-Pilot · Fleet Health & Routes Decision Support System.',
  a11yTitle: 'Accessibility Statement',
  a11yBody:
    'Bus Co-Pilot provides a skip-to-content link, adjustable text scaling (90%–125%), Normal / High Contrast / Dark display modes, English / Telugu interface chrome, keyboard-focusable controls with visible 3px focus rings, and icon + text + border-weight risk indicators so meaning is never conveyed by colour alone.',
  closeLabel: 'Close',
};

// needs native-speaker review
const TE: Translations = {
  skipToMain: 'ప్రధాన విషయానికి వెళ్లండి', // needs native-speaker review
  appTitle: 'బస్ కో-పైలట్', // needs native-speaker review
  appSubtitle: 'పబ్లిక్ బస్ ఫ్లీట్ హెల్త్ & రూట్ రేషనలైజేషన్ కో-పైలట్', // needs native-speaker review
  amberBanner: 'బస్ కో-పైలట్ · ఫ్లీట్ హెల్త్ & రూట్స్ నిర్ణయ సహాయం', // needs native-speaker review
  navOverview: 'అవలోకనం', // needs native-speaker review
  navBuses: 'బస్సులు', // needs native-speaker review
  navModel: 'మోడల్ పనితీరు', // needs native-speaker review
  navGovernance: 'పాలన & ప్రమాణాలు', // needs native-speaker review
  dayLabel: 'రోజు', // needs native-speaker review
  modeNormal: 'సాధారణం', // needs native-speaker review
  modeHighContrast: 'హై కాంట్రాస్ట్', // needs native-speaker review
  modeDark: 'డార్క్', // needs native-speaker review
  riskLow: 'తక్కువ ప్రమాదం', // needs native-speaker review
  riskMedium: 'మధ్యస్థ ప్రమాదం', // needs native-speaker review
  riskHigh: 'అధిక ప్రమాదం', // needs native-speaker review
  footerModelVersion: 'మోడల్ వెర్షన్', // needs native-speaker review
  footerTrainedAt: 'శిక్షణ సమయం (UTC)', // needs native-speaker review
  footerAccessibility: 'యాక్సెసిబిలిటీ ప్రకటన', // needs native-speaker review
  footerGovernance: 'మోడల్ గవర్నెన్స్', // needs native-speaker review
  footerDisclaimer: 'బస్ కో-పైలట్ · ఫ్లీట్ హెల్త్ & రూట్స్ నిర్ణయ సహాయ వ్యవస్థ.', // needs native-speaker review
  a11yTitle: 'యాక్సెసిబిలిటీ ప్రకటన', // needs native-speaker review
  a11yBody:
    'ఈ ప్రోటోటైప్ కీబోర్డ్ నావిగేషన్, టెక్స్ట్ పరిమాణం (90%–125%), సాధారణ / హై కాంట్రాస్ట్ / డార్క్ మోడ్లు, తెలుగు / ఇంగ్లీష్ భాషా ఎంపిక మరియు రంగుపై మాత్రమే ఆధారపడని ప్రమాద సూచికలను అందిస్తుంది.', // needs native-speaker review
  closeLabel: 'మూసివేయి', // needs native-speaker review
};

export const I18N: Record<Lang, Translations> = {
  en: EN,
  te: TE,
};
