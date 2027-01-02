/* HRE Solutions · Security and Risk Management System
   Sign-in accounts.

   No password is stored here. Each account keeps a random salt and the
   PBKDF2-SHA256 hash of its password (210,000 rounds), so the page source
   shows nothing that can be used to sign in. The check runs in the browser
   until the accounts table and its access rules are switched on in the
   database; at that point this file is replaced by the database lookup and
   the hashes move server-side. */
window.SMAO_ACCOUNTS = [
  {
    username: 'helframawy',
    name: 'Hany Elframawy',
    role: 'security_manager',
    reserved: true,
    iterations: 210000,
    salt: 'aHBCvjtCs8dRlLUwja41Yw==',
    hash: 'sScfzq2rUuF78Q4sOm6NI/d0MlEsjM9yxT3l/tuI4w4='
  },
  {
    username: 'manager',
    name: 'Security Manager (review)',
    role: 'security_manager',
    review: true,
    iterations: 210000,
    salt: 'MNNyUbjEEQTGVWJVmYu1wA==',
    hash: 'zgtey4/llENwwostWFi9Fjlo9+Ez30u3ACxjjE9fSxs='
  },
  {
    username: 'deputy',
    name: 'Deputy (review)',
    role: 'deputy_security_manager',
    review: true,
    iterations: 210000,
    salt: 'MNNyUbjEEQTGVWJVmYu1wA==',
    hash: 'zgtey4/llENwwostWFi9Fjlo9+Ez30u3ACxjjE9fSxs='
  },
  {
    username: 'admin',
    name: 'Administrator (review)',
    role: 'admin',
    review: true,
    iterations: 210000,
    salt: 'MNNyUbjEEQTGVWJVmYu1wA==',
    hash: 'zgtey4/llENwwostWFi9Fjlo9+Ez30u3ACxjjE9fSxs='
  }
];
