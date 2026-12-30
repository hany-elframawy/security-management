/* ==========================================================================
   HRE Solutions — Security Management. Configuration.
   This is the ONLY file to edit when the app moves to another host, another
   repository, or another Supabase project. Nothing here is a secret: the
   publishable key is designed to sit in a browser, and the database refuses
   anonymous traffic and enforces access by role.
   ========================================================================== */
window.SMAO_CONFIG = {
  appName: 'HRE Solutions',
  organisation: 'HRE Solutions',
  subName: 'Security and Risk Management System',
  slogan: 'Security, made simple and powerful.',
  client: 'National Sky',
  serviceProvider: 'Musanda Security Services',
  rights: 'All rights reserved to HRE Solutions · Hany Elframawy',
  version: '0.8.0',

  /* Data source: project security-management, eu-central-1 (Frankfurt). */
  db: {
    mode: 'local',                 // 'local' | 'supabase'
    supabaseUrl: 'https://ddgmoogyaktqewgkdptt.supabase.co',
    supabaseAnonKey: 'sb_publishable_woeLMCgI7M041iUd83U82A_Tls6t24O',
    project: 'security-management',
    region: 'eu-central-1 (Frankfurt)',
    table: 'incidents',
    writesEnabled: false
  },
  /* Sign-in accounts live in assets/accounts.js: a salt and a PBKDF2 hash per
     account, never a password. The accounts table replaces that file when the
     database step lands. */
};
