/* ==========================================================================
   HRE Solutions · Security Management
   Single-page shell: sections, incident forms, dashboard, reports.
   No build step, no external dependencies.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- config */

  /* Everything host-specific lives in config.js. Nothing here is a secret. */
  var CONFIG = window.SMAO_CONFIG || {
    appName: 'HRE Solutions',
    organisation: 'HRE Solutions',
    version: '0.8.0',
    db: { mode: 'local', supabaseUrl: '', supabaseAnonKey: '', table: 'incidents', writesEnabled: false },
    demoAccounts: []
  };

  /* The three forms. Field lists are deliberately absent: they come from the
     incident template the client is sending, and are agreed before they are
     written into FORM_SCHEMA. */
  var INCIDENT_TYPES = [
    { id: 'theft',    name: 'Theft Incident',    code: 'THF', cls: 'theft',
      icon: 'i-theft',    blurb: 'Reported theft of property, assets or equipment.' },
    { id: 'sabotage', name: 'Sabotage incident', code: 'SAB', cls: 'sabotage',
      icon: 'i-sabotage', blurb: 'Deliberate damage or interference with property or operations.' },
    { id: 'fire',     name: 'Fire incident',     code: 'FIR', cls: 'fire',
      icon: 'i-fire',     blurb: 'Fire, smoke or combustion events on a site.' },
    { id: 'harassment', name: 'Harassment incident', code: 'HAR', cls: 'theft', sensitive: true,
      icon: 'i-alert',   blurb: 'Harassment, bullying or discrimination between people at work.' },
    { id: 'violence',  name: 'Physical violence incident', code: 'VIO', cls: 'sabotage',
      icon: 'i-sabotage', blurb: 'Physical altercations, assault or injury between people on site.' },
    { id: 'injury',    name: 'Injury Incident',   code: 'INJ', cls: 'injury',
      icon: 'i-alert',    blurb: 'An injury to a person on site: what happened, what was hurt, how serious it was and what was done.' },
    { id: 'collision', name: 'Vehicle Collision', code: 'COL', cls: 'collision',
      icon: 'i-alert',    blurb: 'Any vehicle with an object or with another vehicle: what was involved, the damage, the injuries and what was reported.' },
    /* The templates the taxonomy added. A record keeps its template in `type`,
       and the two levels of the category beside it. */
    { id: 'lostchild', name: 'Lost Child', code: 'LCH', cls: 'theft', icon: 'i-alert',
      blurb: 'A child lost or taken on site: who the child is, who the guardian is, and what was done.' },
    { id: 'attack', name: 'Attack', code: 'ATK', cls: 'sabotage', icon: 'i-alert',
      blurb: 'An attack on people or property: the weapon, the injuries, the police and the scene.' },
    { id: 'closure', name: 'Mall closure', code: 'MCL', cls: 'fire', icon: 'i-alert',
      blurb: 'A gate, a unit, parking or the whole mall closed: why, by whom, for how long.' },
    { id: 'utility', name: 'Utility failure', code: 'UTL', cls: 'injury', icon: 'i-alert',
      blurb: 'Water, gas, chemical, drainage or electricity: the area, the duration and what was done.' },
    { id: 'generic', name: 'Incident', code: 'GEN', cls: 'sabotage', icon: 'i-alert',
      blurb: 'A short description for the incidents that need no field list of their own.' }
  ];

  /* Types with a Word version of the blank sheet built and shipped. A type without one
     hides the button rather than offering a download that goes nowhere. */
  var WORD_READY = ['theft', 'sabotage', 'fire', 'injury', 'collision'];

  /* Shared opening sections, so every incident type records the same envelope. */
  function incidentHead(typeLabel) {
    return [
      { id: 'incident', title: 'Incident', fields: [
        { id: 'title', label: 'Incident title', type: 'text', required: true, wide: true,
          hint: 'One line naming the incident' },
        { id: 'reference', label: 'Reference', type: 'auto', hint: 'Generated when the incident is saved' },
        { id: 'incident_at', label: 'Date and time of incident', type: 'datetime', required: true },
        { id: 'reported_at', label: 'Date and time reported', type: 'datetime', required: true },
        { id: 'reported_by_name', label: 'Reported by (name)', type: 'text', required: true },
        { id: 'reported_by_role', label: 'Reported by (role)', type: 'text', required: true },
        { id: 'reported_by_contact', label: 'Reported by (contact)', type: 'text', required: true }
      ] },
      { id: 'narrative', title: 'Incident narrative', fields: [
        { id: 'narrative', label: 'What happened', type: 'textarea', rows: 9, required: true, wide: true,
          counter: true, max: 6000, tall: true,
          hint: 'Write what happened in the order it happened: what was seen, when, where, who was present and what was done.' }
      ] },
      { id: 'location', title: 'Location', fields: [
        { id: 'site', label: 'Zone', type: 'location', required: true,
        hint: 'The building or property' },
        { id: 'area_type', label: 'Area type', type: 'select', required: true,
          options: ['Office', 'Store', 'Car park', 'Zone'] }
      ] }
    ];
  }

  function incidentTail() {
    return [
      { id: 'assessment', title: 'Assessment', fields: [
        { id: 'severity', label: 'Severity', type: 'select', required: true,
          options: ['Major Incident', 'Minor Incident'] },
        { id: 'status', label: 'Status', type: 'auto', value: 'Pending',
          hint: 'Set by the workflow: Pending when submitted, Closed when the Security Manager saves it' },
        { id: 'officer', label: 'Investigating officer', type: 'text', required: true },
        { id: 'recommendations', label: 'Recommendations', type: 'textarea', wide: true },
        { id: 'signoff_name', label: 'Sign-off name', type: 'text', required: true },
        { id: 'signoff_date', label: 'Sign-off date', type: 'date', required: true }
      ] },
      { id: 'attachments', title: 'Attachments', fields: [
        { id: 'files', label: 'Photos and documents', type: 'files', wide: true,
          hint: 'Photo and document upload is not open yet' }
      ] }
    ];
  }

  var HARASSMENT_SCHEMA = incidentHead('Harassment').concat([
    { id: 'affected', title: 'Person affected', fields: [
      { id: 'affected_name', label: 'Who was affected', type: 'text', required: true },
      { id: 'affected_role', label: 'Their role', type: 'text', required: true },
      { id: 'anonymous', label: 'Wishes to remain anonymous', type: 'yesno', required: true },
      { id: 'confidentiality', label: 'Confidentiality level', type: 'select', required: true,
        options: ['Restricted', 'Confidential', 'Internal'] }
    ] },
    { id: 'conduct', title: 'The conduct', fields: [
      { id: 'nature', label: 'Nature of the harassment', type: 'checks', required: true, wide: true,
        options: ['Verbal', 'Physical', 'Sexual', 'Bullying', 'Discriminatory', 'Online'] },
      { id: 'pattern', label: 'Pattern', type: 'radio', required: true,
        options: [{ v: 'single', t: 'Single event' }, { v: 'repeated', t: 'Repeated, with a pattern' }] },
      { id: 'relationship', label: 'Relationship between the parties', type: 'text', required: true,
        hint: 'For example line manager and team member, colleagues, contractor and employee' },
      { id: 'witness_willing', label: 'Witness willing to come forward', type: 'yesno', required: true },
      { id: 'description', label: 'What was said or done', type: 'textarea', rows: 4, required: true, wide: true }
    ] },
    { id: 'measures', title: 'Immediate measures', fields: [
      { id: 'safety_measures', label: 'Immediate safety measures taken', type: 'textarea', rows: 3, required: true, wide: true,
        hint: 'For example separating the parties, changing shifts, escorting the person to their car' },
      { id: 'hr_legal', label: 'HR or legal informed', type: 'yesno', required: true },
      { id: 'hr_reference', label: 'HR or legal reference', type: 'text', when: { field: 'hr_legal', is: 'yes' } }
    ] }
  ]).concat(incidentTail());

  var VIOLENCE_SCHEMA = incidentHead('Physical violence').concat([
    { id: 'parties', title: 'People involved', fields: [
      { id: 'party_a', label: 'Person or side A', type: 'text', required: true },
      { id: 'party_a_role', label: 'A: role', type: 'text' },
      { id: 'party_b', label: 'Person or side B', type: 'text', required: true },
      { id: 'party_b_role', label: 'B: role', type: 'text' },
      { id: 'witnesses', label: 'Witnesses', type: 'textarea', wide: true,
        hint: 'Names and contact details, or “none”' }
    ] },
    { id: 'injury', title: 'Injury', fields: [
      { id: 'any_injured', label: 'Anyone injured', type: 'yesno', required: true },
      { id: 'injury_severity', label: 'Injury severity', type: 'select',
        options: ['Minor', 'Moderate', 'Serious'], when: { field: 'any_injured', is: 'yes' } },
      { id: 'medical_treatment', label: 'Medical treatment needed', type: 'yesno', when: { field: 'any_injured', is: 'yes' } },
      { id: 'ambulance', label: 'Ambulance needed', type: 'yesno', when: { field: 'any_injured', is: 'yes' } },
      { id: 'injury_detail', label: 'Who was injured and how', type: 'textarea', wide: true, when: { field: 'any_injured', is: 'yes' } }
    ] },
    { id: 'response', title: 'Response', fields: [
      { id: 'weapons', label: 'Weapons involved', type: 'yesno', required: true },
      { id: 'weapon_detail', label: 'What weapon', type: 'text', when: { field: 'weapons', is: 'yes' } },
      { id: 'police', label: 'Police called', type: 'yesno', required: true },
      { id: 'police_ref', label: 'Police reference', type: 'text', when: { field: 'police', is: 'yes' } },
      { id: 'detained_suspended', label: 'Anyone detained or suspended', type: 'yesno', required: true },
      { id: 'detained_detail', label: 'Who, and what was done', type: 'textarea', wide: true,
        when: { field: 'detained_suspended', is: 'yes' } },
      { id: 'immediate_actions', label: 'Immediate actions taken', type: 'textarea', rows: 3, required: true, wide: true,
        hint: 'Including separation of the parties and who attended' }
    ] }
  ]).concat(incidentTail());

  /* Injury — the field list the client gave, in his order. The nature of the
     injury is a wrapped row of small toggles, so the form keeps the same
     height as the others. */
  var INJURY_NATURE = ['Cut', 'Burn', 'Fracture', 'Sprain or strain', 'Back or neck', 'Eye', 'Head',
    'Electric shock', 'Chemical', 'Fall', 'Struck by an object', 'Animal bite', 'Other'];

  var INJURY_SCHEMA = [
    { id: 'incident', title: 'Injury', fields: [
      { id: 'title', label: 'Incident title', type: 'text', required: true, wide: true,
        hint: 'One line naming the injury' },
      { id: 'reference', label: 'Reference', type: 'auto', hint: 'Generated when the incident is saved' },
      { id: 'incident_at', label: 'Date and time of the injury', type: 'datetime', required: true },
      { id: 'site', label: 'Zone', type: 'location', required: true, hint: 'The building or property' },
      { id: 'exact_location', label: 'Exact location', type: 'text', required: true,
        hint: 'Where on the site, for example the loading bay or the third-floor corridor' }
    ] },
    { id: 'injured', title: 'Injured person', fields: [
      { id: 'person_name', label: 'Full name', type: 'text', required: true },
      { id: 'person_nid', label: 'National ID', type: 'text', required: true },
      { id: 'person_job', label: 'Job title', type: 'text', required: true },
      { id: 'person_company', label: 'Company', type: 'text', required: true }
    ] },
    { id: 'nature', title: 'Body part and nature of the injury', fields: [
      { id: 'body_part', label: 'Body part affected', type: 'text', required: true },
      { id: 'injury_nature', label: 'Nature of injury', type: 'checks', required: true, wide: true, compact: true,
        options: INJURY_NATURE, hint: 'Tick all that apply' },
      { id: 'cause', label: 'Cause and how it happened', type: 'textarea', rows: 3, required: true, wide: true }
    ] },
    { id: 'severity', title: 'Severity', fields: [
      { id: 'severity', label: 'Severity', type: 'radio', required: true, wide: true,
        options: [{ v: 'first_aid', t: 'First aid only' }, { v: 'on_site', t: 'Treated on site' },
                  { v: 'hospital', t: 'Hospital' }, { v: 'lost_time', t: 'Lost time' }] }
    ] },
    { id: 'witnesses', title: 'Witnesses', fields: [
      { id: 'witness_names', label: 'Witnesses (names)', type: 'textarea', rows: 2, required: true, wide: true,
        hint: 'Names, or “none”' },
      { id: 'witness_statements', label: 'Their statements', type: 'textarea', rows: 3, wide: true }
    ] },
    { id: 'action', title: 'Immediate action', fields: [
      { id: 'immediate_action', label: 'Immediate action taken', type: 'textarea', rows: 3, required: true, wide: true,
        hint: 'First aid given, the area made safe, the person moved or sent to hospital' },
      { id: 'action_by', label: 'Action taken by', type: 'text', required: true, hint: 'Name and role' }
    ] },
    { id: 'report', title: 'Reported by', fields: [
      { id: 'reported_by_name', label: 'Reported by (name)', type: 'text', required: true },
      { id: 'reported_by_role', label: 'Reported by (role)', type: 'text' },
      { id: 'signature', label: 'Signature', type: 'text', hint: 'Signed on the printed sheet' },
      { id: 'reported_date', label: 'Date', type: 'date', required: true }
    ] },
    { id: 'attachments', title: 'Attachment', fields: [
      { id: 'files', label: 'Photo or medical note', type: 'files', wide: true,
        hint: 'Photo and document upload is not open yet' }
    ] }
  ];

  /* Theft — the field list the client gave, in his order. */
  var THEFT_METHODS = ['Forced entry', 'Broken lock', 'Taken during duty', 'By deception', 'Other'];

  var THEFT_SCHEMA = [
    { id: 'incident', title: 'Theft', fields: [
      { id: 'title', label: 'Incident title', type: 'text', required: true, wide: true,
        hint: 'One line naming the theft' },
      { id: 'reference', label: 'Reference', type: 'auto', hint: 'Generated when the incident is saved' },
      { id: 'incident_at', label: 'Date and time of the theft', type: 'datetime', required: true },
      { id: 'site', label: 'Zone', type: 'location', required: true, hint: 'The building or property' },
      { id: 'exact_location', label: 'Exact location', type: 'text', required: true,
        hint: 'Where on the site, for example the store room or the main gate' }
    ] },
    { id: 'taken', title: 'What was taken', fields: [
      { id: 'item', label: 'Item', type: 'text', required: true, wide: true },
      { id: 'quantity', label: 'Quantity', type: 'number', min: 1, value: 1 },
      { id: 'marks', label: 'Identifying marks or serial', type: 'text' },
      { id: 'value', label: 'Estimated value', type: 'money', step: '0.01' },
      { id: 'owner', label: 'Owner of the item', type: 'text', required: true }
    ] },
    { id: 'how', title: 'How it happened', fields: [
      { id: 'narrative', label: 'What happened', type: 'textarea', rows: 6, required: true, wide: true,
        counter: true, max: 6000, tall: true,
        hint: 'In your own words: what was seen, when, where, who was present and what was done.' },
      { id: 'method', label: 'Method, if known', type: 'checks', wide: true, compact: true,
        options: THEFT_METHODS, hint: 'Tick all that apply' }
    ] },
    { id: 'duty', title: 'Who was on duty', fields: [
      { id: 'duty_name', label: 'Name', type: 'text', required: true },
      { id: 'duty_post', label: 'Post', type: 'text', required: true },
      { id: 'duty_shift', label: 'Shift', type: 'text', required: true }
    ] },
    { id: 'custody', title: 'Custody and access', fields: [
      { id: 'in_custody', label: 'Was the item in his custody', type: 'yesno', required: true },
      { id: 'custodian', label: 'Whose custody', type: 'text' },
      { id: 'access', label: 'Who else had access', type: 'textarea', rows: 3, wide: true }
    ] },
    { id: 'discovery', title: 'Discovery', fields: [
      { id: 'found_by', label: 'Who found it', type: 'text', required: true },
      { id: 'found_at', label: 'When it was found', type: 'datetime', required: true },
      { id: 'first_action', label: 'What was done first', type: 'textarea', rows: 3, required: true, wide: true }
    ] },
    { id: 'police', title: 'Police', fields: [
      { id: 'police_reported', label: 'Reported to the police', type: 'yesno', required: true },
      { id: 'police_station', label: 'Station', type: 'text', when: { field: 'police_reported', is: 'yes' } },
      { id: 'police_report_no', label: 'Report number', type: 'text', when: { field: 'police_reported', is: 'yes' } },
      { id: 'police_officer', label: 'Officer', type: 'text', when: { field: 'police_reported', is: 'yes' } },
      { id: 'police_date', label: 'Date reported', type: 'date', when: { field: 'police_reported', is: 'yes' } }
    ] },
    { id: 'evidence', title: 'CCTV and evidence', fields: [
      { id: 'cctv', label: 'Footage available', type: 'yesno', required: true },
      { id: 'cctv_ref', label: 'Footage reference', type: 'text', when: { field: 'cctv', is: 'yes' } },
      { id: 'photos', label: 'Photos taken', type: 'yesno', required: true },
      { id: 'records', label: 'Records kept', type: 'textarea', rows: 3, wide: true,
        hint: 'What was written down, and where it is kept' }
    ] },
    { id: 'witnesses', title: 'Witnesses', fields: [
      { id: 'witness_names', label: 'Witnesses (names)', type: 'textarea', rows: 2, required: true, wide: true,
        hint: 'Names and contact details, or “none”' },
      { id: 'witness_statements', label: 'Their statements', type: 'textarea', rows: 3, wide: true }
    ] }
  ];

  /* Vehicle collision — the field list the client gave, in his order. */
  var COLLISION_MOVEMENT = ['Reversing', 'Turning', 'Parked', 'Straight', 'Loading', 'Other'];

  var COLLISION_SCHEMA = [
    { id: 'incident', title: 'Collision', fields: [
      { id: 'title', label: 'Incident title', type: 'text', required: true, wide: true,
        hint: 'One line naming the collision' },
      { id: 'reference', label: 'Reference', type: 'auto', hint: 'Generated when the incident is saved' },
      { id: 'incident_at', label: 'Date and time', type: 'datetime', required: true },
      { id: 'site', label: 'Zone', type: 'location', required: true, hint: 'The building or property' },
      { id: 'exact_location', label: 'Exact location', type: 'text', required: true,
        hint: 'Where it happened, for example the north yard or the gate approach' },
      { id: 'conditions', label: 'Road or yard conditions', type: 'text', wide: true,
        hint: 'Surface, light, weather, congestion' },
      { id: 'collision_kind', label: 'Kind of collision', type: 'radio', required: true, wide: true,
        options: [{ v: 'object', t: 'Vehicle with an object' }, { v: 'vehicle', t: 'Vehicle with another vehicle' }],
        hint: 'Pick one. The second vehicle section opens only when another vehicle was involved' }
    ] },
    { id: 'our_vehicle', title: 'The first vehicle', fields: [
      { id: 'our_plate', label: 'Plate number', type: 'text', required: true },
      { id: 'our_model', label: 'Make and model', type: 'text', required: true },
      { id: 'our_colour', label: 'Colour', type: 'text' },
      { id: 'our_driver', label: 'Driver name', type: 'text', required: true },
      { id: 'our_licence', label: 'Licence number', type: 'text', required: true },
      { id: 'our_company', label: 'Company', type: 'text', required: true,
        hint: 'Whose vehicle it is, ours or anyone else’s' }
    ] },
    { id: 'other_vehicle', title: 'The second vehicle', when: { field: 'collision_kind', is: 'vehicle' }, fields: [
      { id: 'other_plate', label: 'Plate number', type: 'text' },
      { id: 'other_model', label: 'Make and model', type: 'text' },
      { id: 'other_colour', label: 'Colour', type: 'text' },
      { id: 'other_driver', label: 'Driver name', type: 'text' },
      { id: 'other_licence', label: 'Licence number', type: 'text' },
      { id: 'other_insurer', label: 'Insurer', type: 'text' },
      { id: 'other_contact', label: 'Their contact', type: 'text' }
    ] },
    { id: 'how', title: 'What happened', fields: [
      { id: 'narrative', label: 'What happened', type: 'textarea', rows: 5, required: true, wide: true,
        counter: true, max: 6000, tall: true,
        hint: 'In your own words: what was seen, when, where and what was done.' },
      { id: 'movement', label: 'Movement at the time', type: 'checks', required: true, wide: true, compact: true,
        options: COLLISION_MOVEMENT, hint: 'Tick all that apply' }
    ] },
    { id: 'damage', title: 'Damage', fields: [
      { id: 'damage_ours', label: 'Damage to the first vehicle', type: 'textarea', rows: 2, wide: true },
      { id: 'damage_other', label: 'Damage to the second vehicle', type: 'textarea', rows: 2, wide: true },
      { id: 'damage_property', label: 'Damage to property', type: 'textarea', rows: 2, wide: true },
      { id: 'estimate', label: 'Estimated cost', type: 'money', step: '0.01' }
    ] },
    { id: 'injuries', title: 'Injuries', fields: [
      { id: 'any_hurt', label: 'Anyone hurt', type: 'yesno', required: true },
      { id: 'hurt_who', label: 'Who was hurt', type: 'text', when: { field: 'any_hurt', is: 'yes' } },
      { id: 'hurt_severity', label: 'How serious', type: 'select', when: { field: 'any_hurt', is: 'yes' },
        options: ['First aid only', 'Treated on site', 'Hospital', 'Lost time'] }
    ] },
    { id: 'police', title: 'Police and insurance', fields: [
      { id: 'police_reported', label: 'Reported to the police', type: 'yesno', required: true },
      { id: 'police_station', label: 'Station', type: 'text', when: { field: 'police_reported', is: 'yes' } },
      { id: 'police_report_no', label: 'Report number', type: 'text', when: { field: 'police_reported', is: 'yes' } },
      { id: 'insurer_notified', label: 'Insurer notified', type: 'yesno', required: true }
    ] },
    { id: 'witnesses', title: 'Witnesses', fields: [
      { id: 'witness_names', label: 'Witnesses (names)', type: 'textarea', rows: 2, required: true, wide: true,
        hint: 'Names and contact details, or “none”' },
      { id: 'witness_statements', label: 'Their statements', type: 'textarea', rows: 3, wide: true }
    ] },
    { id: 'evidence', title: 'Evidence', fields: [
      { id: 'photos', label: 'Photos taken', type: 'yesno', required: true },
      { id: 'cctv', label: 'CCTV covering the area', type: 'yesno' },
      { id: 'cctv_ref', label: 'Camera reference', type: 'text', when: { field: 'cctv', is: 'yes' } },
      { id: 'records', label: 'Records kept', type: 'textarea', rows: 2, wide: true,
        hint: 'What was written down, and where it is kept' }
    ] }
  ].concat(incidentTail());


  /* ------------------------------------------------- the taxonomy's templates
     Five templates cover the subcategories that had none: a lost child, an
     attack, a closure, a utility failure, and one plain description for the
     rest. Each carries what a security manager would actually write down, and
     no more. */
  var LOSTCHILD_SCHEMA = incidentHead('Lost child').concat([
    { id: 'child', title: 'The child', fields: [
      { id: 'child_name', label: 'Child name', type: 'text', required: true },
      { id: 'child_age', label: 'Age', type: 'text' },
      { id: 'child_description', label: 'Description', type: 'textarea', rows: 3, wide: true,
        hint: 'Clothes, hair, height, anything that helps someone recognise the child' },
      { id: 'photo_available', label: 'A photo is available', type: 'yesno' }
    ] },
    { id: 'guardian', title: 'Guardian', fields: [
      { id: 'guardian_name', label: 'Guardian name', type: 'text', required: true },
      { id: 'guardian_relation', label: 'Relation to the child', type: 'text' },
      { id: 'guardian_contact', label: 'Guardian contact', type: 'text', required: true }
    ] },
    { id: 'circumstances', title: 'How and where', fields: [
      { id: 'last_seen_at', label: 'Last seen', type: 'datetime', required: true },
      { id: 'last_seen_place', label: 'Last seen where', type: 'text', required: true },
      { id: 'found_at', label: 'Found at', type: 'datetime' },
      { id: 'found_place', label: 'Found where', type: 'text' }
    ] },
    { id: 'response', title: 'What was done', fields: [
      { id: 'search_started_at', label: 'Search started', type: 'datetime' },
      { id: 'cctv_reference', label: 'CCTV reference', type: 'text',
        hint: 'The camera and the time range reviewed' },
      { id: 'pa_announcement', label: 'Announcement made over the PA', type: 'yesno' },
      { id: 'police_called', label: 'Police called', type: 'yesno' },
      { id: 'police_reference', label: 'Police reference', type: 'text', when: { field: 'police_called', is: 'yes' } },
      { id: 'outcome', label: 'Outcome', type: 'select',
        options: ['Found safe', 'Found injured', 'Handed to the police', 'Still missing'] }
    ] }
  ]).concat(incidentTail());

  var ATTACK_SCHEMA = incidentHead('Attack').concat([
    { id: 'threat', title: 'The attack', fields: [
      { id: 'weapon', label: 'Weapon or method', type: 'select', required: true,
        options: ['None seen', 'Cold steel weapon', 'Firearm', 'Explosive device', 'Vehicle', 'Other'] },
      { id: 'attackers', label: 'How many attackers', type: 'text' },
      { id: 'target', label: 'Who or what was targeted', type: 'text', required: true },
      { id: 'suspect_description', label: 'Description of the attacker', type: 'textarea', rows: 3, wide: true }
    ] },
    { id: 'people', title: 'People', fields: [
      { id: 'injuries', label: 'Anyone injured', type: 'yesno', required: true },
      { id: 'injured_count', label: 'How many injured', type: 'text', when: { field: 'injuries', is: 'yes' } },
      { id: 'injuries_detail', label: 'The injuries', type: 'textarea', rows: 3, when: { field: 'injuries', is: 'yes' } },
      { id: 'ambulance_called', label: 'Ambulance called', type: 'yesno' },
      { id: 'police_called', label: 'Police called', type: 'yesno' },
      { id: 'police_reference', label: 'Police reference', type: 'text', when: { field: 'police_called', is: 'yes' } }
    ] },
    { id: 'scene', title: 'The scene', fields: [
      { id: 'evacuation', label: 'Evacuation carried out', type: 'yesno' },
      { id: 'lockdown', label: 'Area locked down', type: 'yesno' },
      { id: 'cctv_reference', label: 'CCTV reference', type: 'text' },
      { id: 'evidence_secured', label: 'Evidence secured', type: 'yesno' },
      { id: 'actions_taken', label: 'What security did', type: 'textarea', rows: 4, wide: true, required: true }
    ] }
  ]).concat(incidentTail());

  var CLOSURE_SCHEMA = incidentHead('Mall closure').concat([
    { id: 'closure', title: 'What was closed', fields: [
      { id: 'what_closed', label: 'What was closed', type: 'text', required: true },
      { id: 'units_affected', label: 'Units or areas affected', type: 'text',
        hint: 'Unit numbers, gates, parking levels' },
      { id: 'reason', label: 'Reason', type: 'select', required: true,
        options: ['Safety', 'Maintenance', 'Police request', 'Weather', 'Other'] },
      { id: 'ordered_by', label: 'Ordered by', type: 'text', required: true }
    ] },
    { id: 'timing', title: 'Timing', fields: [
      { id: 'closed_at', label: 'Closed at', type: 'datetime', required: true },
      { id: 'reopened_at', label: 'Reopened at', type: 'datetime' },
      { id: 'duration', label: 'Duration', type: 'text', hint: 'For example 2 hours 30 minutes' }
    ] },
    { id: 'impact', title: 'Impact and notice', fields: [
      { id: 'tenants_notified', label: 'Tenants notified', type: 'yesno' },
      { id: 'public_notified', label: 'Public told at the entrances', type: 'yesno' },
      { id: 'security_deployed', label: 'Security posted', type: 'text' },
      { id: 'notes', label: 'Notes', type: 'textarea', rows: 3, wide: true }
    ] }
  ]).concat(incidentTail());

  var UTILITY_SCHEMA = incidentHead('Utility failure').concat([
    { id: 'failure', title: 'The failure', fields: [
      { id: 'utility', label: 'Utility', type: 'select', required: true,
        options: ['Water', 'Gas', 'Chemical', 'Drainage', 'Electricity'] },
      { id: 'area_affected', label: 'Area affected', type: 'text', required: true },
      { id: 'units_affected', label: 'Units affected', type: 'text' },
      { id: 'started_at', label: 'Started at', type: 'datetime', required: true },
      { id: 'restored_at', label: 'Restored at', type: 'datetime' },
      { id: 'duration', label: 'Duration', type: 'text', hint: 'For example 3 hours' }
    ] },
    { id: 'safety', title: 'Safety', fields: [
      { id: 'area_isolated', label: 'Area isolated or cordoned', type: 'yesno' },
      { id: 'evacuation', label: 'Evacuation carried out', type: 'yesno' },
      { id: 'provider_called', label: 'Utility provider or contractor called', type: 'yesno' },
      { id: 'provider_reference', label: 'Provider reference', type: 'text', when: { field: 'provider_called', is: 'yes' } }
    ] },
    { id: 'impact', title: 'Impact', fields: [
      { id: 'business_interrupted', label: 'Business interrupted', type: 'yesno' },
      { id: 'damage', label: 'Damage caused', type: 'textarea', rows: 3, wide: true },
      { id: 'actions_taken', label: 'What was done', type: 'textarea', rows: 3, wide: true }
    ] }
  ]).concat(incidentTail());

  var GENERIC_SCHEMA = incidentHead('Incident').concat([
    { id: 'detail', title: 'What happened', fields: [
      { id: 'subject', label: 'What it concerns', type: 'text', required: true,
        hint: 'The equipment, the system, the place' },
      { id: 'description', label: 'Description', type: 'textarea', rows: 5, wide: true, required: true },
      { id: 'cause_if_known', label: 'Cause, if known', type: 'text' },
      { id: 'immediate_action', label: 'What was done at once', type: 'textarea', rows: 3, wide: true },
      { id: 'reported_to', label: 'Reported to', type: 'text' },
      { id: 'vendor_ticket', label: 'Vendor or maintenance ticket', type: 'text' }
    ] }
  ]).concat(incidentTail());

  var FORM_SCHEMA = { theft: THEFT_SCHEMA, sabotage: null, fire: null, risk: null,
                      harassment: HARASSMENT_SCHEMA, violence: VIOLENCE_SCHEMA, injury: INJURY_SCHEMA,
                      collision: COLLISION_SCHEMA,
                      lostchild: LOSTCHILD_SCHEMA, attack: ATTACK_SCHEMA, closure: CLOSURE_SCHEMA,
                      utility: UTILITY_SCHEMA, generic: GENERIC_SCHEMA };

  /* Theft Incident — field list supplied by the client, grouped in his sections. */
  var THEFT_SCHEMA = [
    { id: 'incident', title: 'Incident', fields: [
      { id: 'title', label: 'Incident title', type: 'text', required: true, wide: true,
        hint: 'One line naming the incident, for example “Tools taken from the store room”' },
      { id: 'reference', label: 'Reference', type: 'auto', hint: 'Generated when the incident is saved' },
      { id: 'incident_at', label: 'Date and time of incident', type: 'datetime', required: true },
      { id: 'reported_at', label: 'Date and time reported', type: 'datetime', required: true },
      { id: 'reported_by_name', label: 'Reported by (name)', type: 'text', required: true },
      { id: 'reported_by_role', label: 'Reported by (role)', type: 'text', required: true },
      { id: 'reported_by_contact', label: 'Reported by (contact)', type: 'text', required: true }
    ] },
    { id: 'narrative', title: 'Incident narrative', fields: [
      { id: 'narrative', label: 'What happened', type: 'textarea', rows: 11, required: true, wide: true,
        counter: true, max: 6000, tall: true,
        hint: 'Write what happened in the order it happened: what was seen, when, where, who was present and what was done. Full sentences, not abbreviations.' }
    ] },
    { id: 'location', title: 'Location', fields: [
      { id: 'site', label: 'Zone', type: 'location', required: true,
        hint: 'The building or property' },
      { id: 'area_type', label: 'Area type', type: 'select', required: true,
        options: ['Office', 'Store', 'Car park', 'Zone'] }
    ] },
    { id: 'property', title: 'Property', fields: [
      { id: 'property_description', label: 'Property description', type: 'text', required: true, wide: true },
      { id: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, value: 1 },
      { id: 'serial', label: 'Serial or ID', type: 'text' },
      { id: 'value', label: 'Estimated value', type: 'money', required: true, step: '0.01' },
      { id: 'owner', label: 'Owner of the property', type: 'text', required: true }
    ] },
    { id: 'circumstances', title: 'Circumstances', fields: [
      { id: 'discovery', label: 'How it was discovered', type: 'textarea', required: true, wide: true },
      { id: 'witnesses', label: 'Witnesses', type: 'textarea', hint: 'Names and contact details, or “none”', wide: true }
    ] },
    { id: 'security', title: 'Security at the time', fields: [
      { id: 'measures', label: 'Measures in place', type: 'checks', wide: true,
        options: ['CCTV', 'Access control', 'Security guard', 'Alarm system', 'Perimeter fence', 'Lighting', 'Locked storage'] },
      { id: 'cctv', label: 'CCTV present', type: 'yesno' },
      { id: 'camera_ref', label: 'Camera reference', type: 'text', when: { field: 'cctv', is: 'yes' } },
      { id: 'alarm', label: 'Alarm fitted', type: 'yesno' },
      { id: 'guard', label: 'Guard on duty', type: 'yesno' }
    ] },
    { id: 'suspect', title: 'Suspect', fields: [
      { id: 'suspect_state', label: 'Suspect', type: 'radio', required: true,
        options: [{ v: 'known', t: 'Known' }, { v: 'unknown', t: 'Unknown' }] },
      { id: 'suspect_name', label: 'Suspect name', type: 'text', when: { field: 'suspect_state', is: 'known' } },
      { id: 'suspect_description', label: 'Suspect description', type: 'textarea', wide: true,
        when: { field: 'suspect_state', is: 'known' } }
    ] },
    { id: 'actions', title: 'Actions', fields: [
      { id: 'immediate_action', label: 'Immediate action taken', type: 'textarea', required: true, wide: true },
      { id: 'police', label: 'Police notified', type: 'yesno', required: true },
      { id: 'police_station', label: 'Police station', type: 'text', when: { field: 'police', is: 'yes' } },
      { id: 'police_report', label: 'Police report number', type: 'text', when: { field: 'police', is: 'yes' } },
      { id: 'management_notified', label: 'Management notified', type: 'yesno', required: true },
      { id: 'insurance_ref', label: 'Insurance claim reference', type: 'text' }
    ] },
    { id: 'assessment', title: 'Assessment', fields: [
      { id: 'severity', label: 'Severity', type: 'select', required: true,
        options: ['Major Incident', 'Minor Incident'] },
      { id: 'status', label: 'Status', type: 'auto', value: 'Pending',
        hint: 'Set by the workflow: Pending when submitted, Closed when the Security Manager saves it' },
      { id: 'officer', label: 'Investigating officer', type: 'text', required: true },
      { id: 'recommendations', label: 'Recommendations', type: 'textarea', wide: true },
      { id: 'signoff_name', label: 'Sign-off name', type: 'text', required: true },
      { id: 'signoff_date', label: 'Sign-off date', type: 'date', required: true }
    ] },
    { id: 'attachments', title: 'Attachments', fields: [
      { id: 'files', label: 'Photos and documents', type: 'files', wide: true,
        hint: 'Photo and document upload is not open yet' }
    ] }
  ];
  /* Shared opening and closing sections, so every incident type records the same envelope. */
  function incidentHead(typeLabel) {
    return [
      { id: 'incident', title: 'Incident', fields: [
        { id: 'title', label: 'Incident title', type: 'text', required: true, wide: true,
          hint: 'One line naming the incident, for example “' + typeLabel + '”' },
        { id: 'reference', label: 'Reference', type: 'auto', hint: 'Generated when the incident is saved' },
        { id: 'incident_at', label: 'Date and time of incident', type: 'datetime', required: true },
        { id: 'reported_at', label: 'Date and time reported', type: 'datetime', required: true },
        { id: 'reported_by_name', label: 'Reported by (name)', type: 'text', required: true },
        { id: 'reported_by_role', label: 'Reported by (role)', type: 'text', required: true },
        { id: 'reported_by_contact', label: 'Reported by (contact)', type: 'text', required: true }
      ] },
      { id: 'narrative', title: 'Incident narrative', fields: [
        { id: 'narrative', label: 'What happened', type: 'textarea', rows: 10, required: true, wide: true,
          counter: true, max: 6000, tall: true,
          hint: 'Write what happened in the order it happened: what was seen, when, where, who was present and what was done.' }
      ] },
      { id: 'location', title: 'Location', fields: [
        { id: 'site', label: 'Zone', type: 'location', required: true, hint: 'The building or property' },
        { id: 'area_type', label: 'Area type', type: 'select', required: true,
          options: ['Office', 'Store', 'Car park', 'Zone'] }
      ] }
    ];
  }

  function incidentTail() {
    return [
      { id: 'assessment', title: 'Assessment', fields: [
        { id: 'severity', label: 'Severity', type: 'select', required: true, options: ['Major Incident', 'Minor Incident'] },
        { id: 'status', label: 'Status', type: 'auto', value: 'Pending',
          hint: 'Set by the workflow: Pending when submitted, Closed when the Security Manager saves it' },
        { id: 'officer', label: 'Investigating officer', type: 'text', required: true },
        { id: 'recommendations', label: 'Recommendations', type: 'textarea', wide: true },
        { id: 'signoff_name', label: 'Sign-off name', type: 'text', required: true },
        { id: 'signoff_date', label: 'Sign-off date', type: 'date', required: true }
      ] },
      { id: 'attachments', title: 'Attachments', fields: [
        { id: 'files', label: 'Photos and documents', type: 'files', wide: true,
          hint: 'Photo and document upload is not open yet' }
      ] }
    ];
  }

  /* Fire — the field list the client approved. */
  var FIRE_SCHEMA = incidentHead('Smoke in the loading bay').concat([
    { id: 'burned', title: 'What burned', fields: [
      { id: 'item', label: 'Item burned', type: 'text', required: true, wide: true },
      { id: 'quantity', label: 'Quantity', type: 'number', min: 1, value: 1 },
      { id: 'value', label: 'Estimated value', type: 'money', step: '0.01' },
      { id: 'owner', label: 'Owner of the item', type: 'text' }
    ] },
    { id: 'fire_details', title: 'Fire details', fields: [
      { id: 'cause', label: 'Cause', type: 'select', required: true,
        options: ['Electrical', 'Smoking', 'Cooking', 'Suspected arson', 'Unknown'] },
      { id: 'origin', label: 'Area of origin', type: 'text', required: true },
      { id: 'discovery', label: 'How it was discovered', type: 'textarea', wide: true },
      { id: 'started_at', label: 'Time the fire started', type: 'datetime' },
      { id: 'brigade', label: 'Civil defence called', type: 'yesno', required: true },
      { id: 'brigade_ref', label: 'Brigade report reference', type: 'text', when: { field: 'brigade', is: 'yes' } },
      { id: 'brigade_arrived', label: 'Time the brigade arrived', type: 'datetime', when: { field: 'brigade', is: 'yes' } },
      { id: 'extinguished_at', label: 'Time the fire was out', type: 'datetime' }
    ] },
    { id: 'alarm', title: 'Alarm and equipment', fields: [
      { id: 'alarm_activated', label: 'Alarm activated', type: 'yesno', required: true },
      { id: 'extinguisher_used', label: 'Extinguisher used', type: 'yesno', required: true },
      { id: 'extinguisher_type', label: 'Extinguisher type', type: 'select', when: { field: 'extinguisher_used', is: 'yes' },
        options: ['Water', 'Foam', 'Dry powder', 'CO2', 'Wet chemical'] },
      { id: 'extinguisher_count', label: 'Extinguishers used', type: 'number', min: 1, when: { field: 'extinguisher_used', is: 'yes' } },
      { id: 'sprinklers', label: 'Sprinklers activated', type: 'yesno' },
      { id: 'first_aid_equipment', label: 'First-aid equipment used', type: 'text' }
    ] },
    { id: 'injuries', title: 'Injuries', fields: [
      { id: 'any_injuries', label: 'Anyone injured', type: 'yesno', required: true },
      { id: 'injured_count', label: 'Number injured', type: 'number', min: 1, when: { field: 'any_injuries', is: 'yes' } },
      { id: 'injury_severity', label: 'Severity', type: 'select', when: { field: 'any_injuries', is: 'yes' },
        options: ['First aid only', 'Medical treatment', 'Serious', 'Fatal'] },
      { id: 'treatment', label: 'Treatment given', type: 'text', when: { field: 'any_injuries', is: 'yes' } },
      { id: 'hospital', label: 'Hospital', type: 'text', when: { field: 'any_injuries', is: 'yes' } }
    ] },
    { id: 'damage', title: 'Damage', fields: [
      { id: 'extent', label: 'Extent of damage', type: 'select', required: true, options: ['Limited', 'Moderate', 'Total'] },
      { id: 'loss_value', label: 'Value of the loss', type: 'money', step: '0.01' },
      { id: 'structural', label: 'Structural damage', type: 'yesno' },
      { id: 'downtime_hours', label: 'Downtime (hours)', type: 'number', min: 0, step: '0.5' }
    ] },
    { id: 'response', title: 'Response', fields: [
      { id: 'evacuation', label: 'Evacuation carried out', type: 'yesno', required: true },
      { id: 'assembly_point', label: 'Assembly point', type: 'text', when: { field: 'evacuation', is: 'yes' } },
      { id: 'evacuation_lead', label: 'Who led the evacuation', type: 'text', when: { field: 'evacuation', is: 'yes' } },
      { id: 'team_trained', label: 'Response team trained', type: 'yesno' },
      { id: 'response_actions', label: 'Actions taken', type: 'textarea', wide: true }
    ] },
    { id: 'witnesses', title: 'Witnesses and evidence', fields: [
      { id: 'witnesses', label: 'Witnesses', type: 'textarea', wide: true, hint: 'Names and contact details, or “none”' },
      { id: 'cctv', label: 'CCTV covering the area', type: 'yesno' },
      { id: 'cctv_ref', label: 'Camera reference', type: 'text', when: { field: 'cctv', is: 'yes' } },
      { id: 'photos', label: 'Photos taken', type: 'yesno' },
      { id: 'records', label: 'Records kept', type: 'textarea', wide: true, hint: 'What was written down, and where it is held' }
    ] }
  ]).concat(incidentTail());

  /* Sabotage — the field list the client approved. */
  var SABOTAGE_SCHEMA = incidentHead('Deliberate damage to the gate barrier').concat([
    { id: 'target', title: 'Target', fields: [
      { id: 'what', label: 'What was sabotaged', type: 'text', required: true, wide: true },
      { id: 'asset_id', label: 'Asset ID', type: 'text' },
      { id: 'owner', label: 'Owner of the asset', type: 'text' },
      { id: 'criticality', label: 'Criticality', type: 'select', required: true, options: ['Low', 'Medium', 'High', 'Critical'] }
    ] },
    { id: 'method', title: 'Method', fields: [
      { id: 'method', label: 'Method', type: 'select', required: true,
        options: ['Tampering', 'Damage', 'Interference', 'Deliberate obstruction', 'Data alteration'] },
      { id: 'tool', label: 'Tool or means used', type: 'text' },
      { id: 'discovery', label: 'How it was discovered', type: 'textarea', wide: true }
    ] },
    { id: 'impact', title: 'Impact', fields: [
      { id: 'operational_impact', label: 'Operational impact', type: 'textarea', wide: true },
      { id: 'downtime_hours', label: 'Downtime (hours)', type: 'number', min: 0, step: '0.5' },
      { id: 'financial_loss', label: 'Financial loss', type: 'money', step: '0.01' },
      { id: 'safety_impact', label: 'Safety impact', type: 'select', options: ['None', 'Minor', 'Serious'] },
      { id: 'service_affected', label: 'Service affected', type: 'text' }
    ] },
    { id: 'suspect', title: 'Suspect', fields: [
      { id: 'suspect_state', label: 'Suspect', type: 'select', required: true, options: ['Unknown', 'Known', 'Suspected'] },
      { id: 'suspect_name', label: 'Name', type: 'text', when: { field: 'suspect_state', is: 'Known' } },
      { id: 'suspect_position', label: 'Position', type: 'text', when: { field: 'suspect_state', is: 'Known' } },
      { id: 'motive', label: 'Suspected motive', type: 'textarea', wide: true },
      { id: 'relation', label: 'Relation to the area', type: 'text' },
      { id: 'insider', label: 'Insider or outsider', type: 'select', options: ['Insider', 'Outsider', 'Unknown'] }
    ] },
    { id: 'evidence', title: 'Evidence', fields: [
      { id: 'cctv', label: 'CCTV covering the area', type: 'yesno' },
      { id: 'cctv_ref', label: 'Camera reference', type: 'text', when: { field: 'cctv', is: 'yes' } },
      { id: 'access_logs', label: 'Access logs checked', type: 'yesno' },
      { id: 'physical_evidence', label: 'Physical evidence', type: 'textarea', wide: true },
      { id: 'photos', label: 'Photos taken', type: 'yesno' },
      { id: 'items_retained', label: 'Items retained', type: 'textarea', wide: true }
    ] },
    { id: 'response', title: 'Response', fields: [
      { id: 'police', label: 'Police report filed', type: 'yesno', required: true },
      { id: 'police_ref', label: 'Police report reference', type: 'text', when: { field: 'police', is: 'yes' } },
      { id: 'suspension', label: 'Anyone suspended', type: 'yesno' },
      { id: 'investigation', label: 'Investigation opened', type: 'yesno', required: true },
      { id: 'informed', label: 'Who was informed', type: 'textarea', wide: true }
    ] }
  ]).concat(incidentTail());

  FORM_SCHEMA.sabotage = SABOTAGE_SCHEMA;
  FORM_SCHEMA.fire = FIRE_SCHEMA;

  var CURRENCIES = ['EGP', 'USD', 'EUR', 'GBP', 'AED'];

  /* Two statuses only: Pending while the deputy's report waits for review,
     Closed once the Security Manager saves it. */
  var STATUS = {
    draft:     { label: 'Draft',     cls: '' },
    submitted: { label: 'Submitted', cls: 'info' },
    in_review: { label: 'In review', cls: 'info' },
    pending:   { label: 'Submitted', cls: 'info' },
    closed:    { label: 'Closed',    cls: 'ok' }
  };

  /* ----------------------------------------------------------------- data */

  /* The database. Every call carries the signed-in user's token, so the row
     level security rules decide what comes back and what may be written. */
  /* No explanatory sentences on any screen: the heading, the column names, the
     data and the buttons stay. A sentence under a heading, a field hint, an
     information box and a closing note are taken off the screen. A message
     about a save carries its own colour and is never touched. */
  function stripProse(root) {
    var box = root || document.getElementById('view');
    if (!box || box.getAttribute('data-prose') === 'done') return;
    var kill = box.querySelectorAll('.lede, .f-hint, .card-foot, .em-none, .notice, .sub-main');
    Array.prototype.forEach.call(kill, function (el) { el.style.display = 'none'; });
    var heads = box.querySelectorAll('h1');
    Array.prototype.forEach.call(heads, function (el, i) { if (i > 0) el.style.display = 'none'; });
    /* A chip is a status, not a sentence: it stays on the screen however long
       its label is, inside a table or outside one. */
    var maybe = box.querySelectorAll('p, div, span, h1, h2, h3, h4');
    Array.prototype.forEach.call(maybe, function (el) {
      if (el.style.display === 'none') return;
      if (el.children.length) return;
      if (el.closest('table')) return;
      if (el.closest('button, a, label, select')) return;
      /* A message and a bell notice are what the system carries, not a
         sentence written to explain a screen. */
      if (el.closest('.msg-thread, .bell-panel, .narrative, .msg-list, .mail-body, .mail-meta, .mail-earlier, .mail-fixed, .mail-subject')) return;
      var style = el.getAttribute('style') || '';
      if (style.indexOf('color') >= 0) return;
      var t = (el.textContent || '').trim();
      if (t.length > 45) el.style.display = 'none';
    });
  }
  window.SMAO_STRIP = stripProse;
  document.addEventListener('DOMContentLoaded', function () {
    var box = document.getElementById('view');
    if (!box || !window.MutationObserver) return;
    var t = null;
    new MutationObserver(function () {
      window.clearTimeout(t);
      t = window.setTimeout(function () { stripProse(box); }, 60);
    }).observe(box, { childList: true, subtree: true });
  });

  var DB = {
    rows: [],
    loaded: false,
    h: function (sess) {
      return {
        'Content-Type': 'application/json',
        apikey: CONFIG.db.supabaseAnonKey,
        Authorization: 'Bearer ' + ((sess && sess.token) || CONFIG.db.supabaseAnonKey)
      };
    },
    url: function (path) { return CONFIG.db.supabaseUrl + '/rest/v1/' + path; },
    /* A register is read in full, page after page, until the table runs out.
       A fixed row count would hide the oldest records, so no read here has one. */
    paged: function (path, size) {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      var step = size || 1000, out = [], page = 0;
      var go = function () {
        return AUTH.fresh().then(function (s2) {
          return window.fetch(DB.url(path + '&limit=' + step + '&offset=' + (page * step)), { headers: DB.h(s2) });
        }).then(function (r) {
          if (!r.ok) throw new Error('refused ' + r.status);
          return r.json();
        }).then(function (rows) {
          out = out.concat(rows || []);
          if (rows && rows.length === step) { page += 1; return go(); }
          return out;
        });
      };
      return go();
    },
    load: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) { DB.loaded = true; return Promise.resolve([]); }
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incidents?select=*&order=reported_at.desc,id.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) {
        if (!r.ok) throw new Error('refused ' + r.status);
        return r.json();
      }).then(function (rows) {
        if (rows && rows.length === 1000) return DB.paged('incidents?select=*&order=reported_at.desc,id.asc');
        DB.rows = rows.map(DB.toRecord);
        DB.loaded = true;
        return DB.rows;
      }).catch(function () { DB.loaded = true; DB.rows = []; return []; });
    },
    toRecord: function (r) {
      var d = r.data || {};
      return {
        id: r.reference, dbId: r.id, type: r.type, status: r.status,
        title: r.summary || d.title || (r.reference + ' · ' + r.type),
        category_name: r.category_name || '', sub_name: r.sub_name || '',
        category_code: r.category_code || '', sub_code: r.sub_code || '',
        created_at: r.reported_at, site: r.site, location: r.location,
        location_id: r.location_id || null, occurred_at: r.occurred_at || null,
        narrative: d.narrative || r.summary || '',
        fields: d, total_value: r.total_value
      };
    },
    /* The incident taxonomy: a main category and its subcategories, read from
       the database so a new one is a row and not a code change. */
    categories: [],
    loadCategories: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incident_categories?select=id,code,name,parent_id,template,sort_order,active' +
          '&active=is.true&order=sort_order.asc,code.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length === 1000) return DB.paged('incident_categories?select=id,code,name,parent_id,template,sort_order,active&active=is.true&order=sort_order.asc,code.asc');
        return rows;
      }).then(function (rows) {
        DB.categories = rows || []; return DB.categories;
      }).catch(function () { DB.categories = []; return []; });
    },
    /* The reference number of a new incident, taken from the database so two
       officers saving at the same moment cannot land on the same one. */
    /* The numbers two people can need at the same moment are taken from the
       database, never worked out in the browser: the key record number and the
       staff code. Two people saving at once get two numbers. */
    rpcText: function (name) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to save.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('rpc/' + name), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h['Content-Type'] = 'application/json'; return h; })(),
          body: '{}'
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the number (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (v) { return typeof v === 'string' ? v : String(v); });
    },
    nextKeyId: function () { return DB.rpcText('smao_next_key_id'); },
    nextStaffCode: function () { return DB.rpcText('smao_next_staff_code'); },

    nextIncidentReference: function (code) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.resolve(null);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('rpc/smao_next_incident_reference'), {
          method: 'POST', headers: DB.h(s2), body: JSON.stringify({ p_code: code })
        });
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (v) { return typeof v === 'string' ? v : (v ? String(v) : null); })
        .catch(function () { return null; });
    },
    /* The incident figures the dashboard shows are counted by the database,
       never by counting the rows a list happened to load. */
    incidentCounts: null,
    loadIncidentCounts: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve(null);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('rpc/smao_incident_counts'), {
          method: 'POST', headers: DB.h(s2), body: '{}'
        });
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        DB.incidentCounts = j || null; return DB.incidentCounts;
      }).catch(function () { DB.incidentCounts = null; return null; });
    },
    risks: [],
    loadRisks: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('risks?select=*&order=id.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length === 1000) return DB.paged('risks?select=*&order=id.asc');
        return rows;
      }).then(function (rows) {
        DB.risks = rows; return rows;
      }).catch(function () { DB.risks = []; return []; });
    },
    createRisk: function (row) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to save a risk.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('risks'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(row)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the save (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    locs: [],
    loadLocations: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('locations?select=*&order=name.asc,id.asc&limit=500'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length === 500) return DB.paged('locations?select=*&order=name.asc,id.asc');
        return rows;
      }).then(function (rows) {
        DB.locs = rows; return rows;
      }).catch(function () { DB.locs = []; return []; });
    },
    createLocation: function (name) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to add a zone.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('locations'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify({ id: 'loc-' + Date.now(), name: name, data: { active: true } })
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the save (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    updateLocation: function (id, changes) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change a zone.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('locations?id=eq.' + encodeURIComponent(id)), {
          method: 'PATCH',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(changes)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      });
    },
    keys: [],
    loadKeys: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('keys_register?select=*&order=id.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length === 1000) return DB.paged('keys_register?select=*&order=id.asc');
        return rows;
      }).then(function (rows) {
        DB.keys = rows; return rows;
      }).catch(function () { DB.keys = []; return []; });
    },
    createKey: function (row) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to add a key record.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('keys_register'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(row)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the save (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    updateKey: function (id, changes) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change a key record.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('keys_register?id=eq.' + encodeURIComponent(id)), {
          method: 'PATCH',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(changes)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    att: {},
    attMeta: {},
    loadAttendance: function (year) {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve({});
      var y = year || new Date().getFullYear();
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('attendance_days?select=person_code,day,code,source,shift_code,stale,roster_status&day=gte.' + y + '-01-01&day=lte.' + y + '-12-31&order=day.asc,person_code.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length === 1000) return DB.paged('attendance_days?select=person_code,day,code,source,shift_code,stale,roster_status&day=gte.' + y + '-01-01&day=lte.' + y + '-12-31&order=day.asc,person_code.asc');
        return rows;
      }).then(function (rows) {
        var map = {}, meta = {};
        rows.forEach(function (r) {
          map[r.person_code + '|' + r.day] = r.code;
          meta[r.person_code + '|' + r.day] = { source: r.source || 'manual', shift: r.shift_code || '',
            stale: !!r.stale, status: r.roster_status || '' };
        });
        DB.att = map; DB.attMeta = meta;
        return map;
      }).catch(function () { DB.att = {}; DB.attMeta = {}; return {}; });
    },
    setAttendance: function (personCode, day, code) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change attendance.'));
      return AUTH.fresh().then(function (s2) {
        var h = DB.h(s2);
        h.Prefer = 'resolution=merge-duplicates,return=representation';
        return window.fetch(DB.url('attendance_days?on_conflict=person_code,day'), {
          method: 'POST', headers: h,
          body: JSON.stringify({ person_code: personCode, day: day, code: code })
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        DB.att[personCode + '|' + day] = code;
        return true;
      });
    },
    people: [],
    titles: [],
    loadTitles: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('staff_titles?select=*&order=sort_order.asc'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        DB.titles = rows; return rows;
      }).catch(function () { DB.titles = []; return []; });
    },
    loadPeople: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('manpower_people?select=*&order=sn.asc'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        DB.people = rows; return rows;
      }).catch(function () { DB.people = []; return []; });
    },
    createPerson: function (person) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to add a person.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('manpower_people'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(person)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the save (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    updatePerson: function (code, changes) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change a person.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('manpower_people?code=eq.' + encodeURIComponent(code)), {
          method: 'PATCH',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(changes)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    perms: [],
    serials: {},
    shifts: [],
    shiftTeam: [],
    roster: [],
    rosterDays: [],
    loadRoster: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return Promise.all([
          window.fetch(DB.url('shifts?select=*&order=sort.asc'), { headers: DB.h(s2) }),
          window.fetch(DB.url('shift_team?select=*'), { headers: DB.h(s2) }),
          /* The daily roster is a window around today, on the site's clock. Any
             other day is read when it is opened, so a roster that has run for
             years never loads whole and never falls out of a fixed block. */
          window.fetch(DB.url('roster_entries?select=*&roster_date=gte.' + CLOCK().addDays(CLOCK().today(), -30) +
            '&roster_date=lte.' + CLOCK().addDays(CLOCK().today(), 60) + '&order=roster_date.asc'), { headers: DB.h(s2) }),
          window.fetch(DB.url('roster_days?select=*&roster_date=gte.' + CLOCK().addDays(CLOCK().today(), -30) +
            '&roster_date=lte.' + CLOCK().addDays(CLOCK().today(), 60) + '&order=roster_date.asc'), { headers: DB.h(s2) })
        ]);
      }).then(function (rs) {
        return Promise.all(rs.map(function (r) { return r.ok ? r.json() : []; }));
      }).then(function (out) {
        DB.shifts = out[0] || []; DB.shiftTeam = out[1] || []; DB.roster = out[2] || []; DB.rosterDays = out[3] || [];
        return DB.roster;
      }).catch(function () { DB.shifts = []; DB.shiftTeam = []; DB.roster = []; DB.rosterDays = []; return []; });
    },
    /* The standing team: one row per shift and post. Upsert, so renaming a post
       in one place changes it everywhere it is read. */
    saveShiftTeam: function (shiftCode, role, personName, personCode) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change the roster.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('shift_team'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'resolution=merge-duplicates,return=minimal'; return h; })(),
          body: JSON.stringify([{ shift_code: shiftCode, role: role, person_name: personName,
            person_code: personCode || null, placeholder: false, updated_at: new Date().toISOString() }])
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return true;
      });
    },
    /* The approved roster writes the month. One row per officer per day, marked
       with the shift and the roster entry it came from, so the attendance can be
       traced back to the shift that was approved. A row already entered by hand
       is left alone and marked as a field entry, which is the difference the
       month view shows. */
    syncAttendanceFromRoster: function (iso, shiftCode) {
      var entries = (DB.roster || []).filter(function (r) {
        return r.roster_date === iso && r.shift_code === shiftCode && (r.role || 'officer') === 'officer' && r.person_code;
      });
      if (!entries.length) return Promise.resolve(0);
      var codes = entries.map(function (r) { return r.person_code; });
      /* A row the administrator typed by hand is never overwritten: it is field
         work. A sample row is ours, so the approved roster takes it over first,
         which is what makes the sheet say where each day came from. */
      return AUTH.fresh().then(function (s2) {
        var h = DB.h(s2);
        h.Prefer = 'return=minimal';
        return window.fetch(DB.url('attendance_days?day=eq.' + iso + '&shift_code=eq.' + shiftCode +
          '&source=eq.sample&person_code=in.(' + codes.join(',') + ')'), {
          method: 'PATCH', headers: h,
          body: JSON.stringify({ source: 'roster', roster_status: 'approved', stale: false, code: 'D' })
        });
      }).then(function () {
        return AUTH.fresh().then(function (s2) {
          var rows = entries.map(function (r) {
            return { person_code: r.person_code, day: iso, code: 'D', source: 'roster',
                     shift_code: shiftCode, roster_entry_id: r.id, roster_status: 'approved', stale: false };
          });
          var h2 = DB.h(s2);
          h2.Prefer = 'resolution=ignore-duplicates,return=minimal';
          return window.fetch(DB.url('attendance_days?on_conflict=person_code,day'), {
            method: 'POST', headers: h2, body: JSON.stringify(rows)
          });
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the attendance (' + r.status + '). ' + t.slice(0, 160)); });
        return entries.length;
      });
    },
    /* A shift that changes after it was approved, or an approval withdrawn,
       flags the day it wrote instead of leaving the month quietly wrong. */
    markAttendanceStale: function (iso, shiftCode, status) {
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('attendance_days?day=eq.' + iso + '&shift_code=eq.' + shiftCode + '&source=eq.roster'), {
          method: 'PATCH',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=minimal'; return h; })(),
          body: JSON.stringify({ stale: true, roster_status: status })
        });
      }).then(function (r) { return r.ok; }).catch(function () { return false; });
    },
    /* The state of one shift on one day: draft, submitted, approved. */
    setRosterStatus: function (iso, shiftCode, status, byName) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change the roster.'));
      var now = new Date().toISOString();
      var row = { roster_date: iso, shift_code: shiftCode, status: status, updated_at: now };
      if (status === 'draft') { row.filled_by = byName || ''; row.filled_at = now; }
      if (status === 'submitted') { row.submitted_by = byName || ''; row.submitted_at = now; row.filled_by = byName || ''; row.filled_at = now; }
      if (status === 'approved') { row.approved_by = byName || ''; row.approved_at = now; }
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('roster_days'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'resolution=merge-duplicates,return=minimal'; return h; })(),
          body: JSON.stringify([row])
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return true;
      });
    },
    /* Replace the officers on one shift for one day. Delete then insert, so the
       day always shows exactly what was typed. */
    setRosterDay: function (iso, shiftCode, names) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change the roster.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('roster_entries?roster_date=eq.' + iso + '&shift_code=eq.' + shiftCode), {
          method: 'DELETE', headers: DB.h(s2)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        if (!names.length) return true;
        return AUTH.fresh().then(function (s3) {
          return window.fetch(DB.url('roster_entries'), {
            method: 'POST',
            headers: (function () { var h = DB.h(s3); h.Prefer = 'return=minimal'; return h; })(),
            body: JSON.stringify(names.map(function (n) {
              var hit = rosterMatchPerson(n);
              return { roster_date: iso, shift_code: shiftCode, role: 'officer',
                       person_name: hit ? rosterFullName(hit) : n,
                       person_code: hit ? hit.code : null };
            }))
          });
        }).then(function (r2) {
          if (!r2.ok) return r2.text().then(function (t) { throw new Error('The database refused the change (' + r2.status + '). ' + t.slice(0, 160)); });
          return true;
        });
      });
    },
    loadPermissions: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('permissions?select=*&order=serial.desc,id.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length === 1000) return DB.paged('permissions?select=*&order=serial.desc,id.asc');
        return rows;
      }).then(function (rows) {
        DB.perms = rows; return rows;
      }).catch(function () { DB.perms = []; return []; });
    },
    /* The running number of each permission type lives in the database, so it
       survives a reload, a restart and a second browser. */
    loadSerials: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve({});
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('permission_serials?select=prefix,last_number'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        var m = {};
        (rows || []).forEach(function (r) { m[r.prefix] = r.last_number; });
        DB.serials = m; return m;
      }).catch(function () { DB.serials = {}; return {}; });
    },
    /* Take the next number for one type. The database increments and returns it
       in a single statement, so two people issuing at the same moment cannot
       land on the same code. */
    nextSerial: function (prefix) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to issue a permission.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('rpc/smao_next_permission_serial'), {
          method: 'POST',
          headers: DB.h(s2),
          body: JSON.stringify({ p_prefix: prefix })
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the number (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (n) {
        var num = (typeof n === 'number') ? n : parseInt(n, 10);
        if (!num) throw new Error('The database did not return a number.');
        DB.serials[prefix] = num;
        return num;
      });
    },
    createPermission: function (payload) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to save this permission.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('permissions'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(payload)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the save (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    getPermission: function (id) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to read this permission.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('permissions?select=*&id=eq.' + encodeURIComponent(id)), { headers: DB.h(s2) });
      }).then(function (r) {
        if (!r.ok) throw new Error('The register refused the read (' + r.status + ').');
        return r.json();
      }).then(function (rows) { return (rows || [])[0] || null; });
    },
    updatePermission: function (id, changes) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change this permission.'));
      return AUTH.fresh().then(function (s2) {
        var h = DB.h(s2); h.Prefer = 'return=representation';
        return window.fetch(DB.url('permissions?id=eq.' + encodeURIComponent(id)), {
          method: 'PATCH', headers: h, body: JSON.stringify(changes)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    },
    setStatus: function (dbId, status) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change this report.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incidents?id=eq.' + encodeURIComponent(dbId)), {
          method: 'PATCH',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify({ status: status })
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      });
    },
    updateIncident: function (dbId, payload) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change this report.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incidents?id=eq.' + encodeURIComponent(dbId)), {
          method: 'PATCH',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(payload)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 160)); });
        return r.json();
      });
    },
    createIncident: function (payload) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to save.'));
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incidents'), {
          method: 'POST',
          headers: (function () { var h = DB.h(s2); h.Prefer = 'return=representation'; return h; })(),
          body: JSON.stringify(payload)
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the save (' + r.status + '). ' + t.slice(0, 200)); });
        return r.json();
      }).then(function (rows) { return rows[0]; });
    }
  };

  var Store = {
    key: 'smao.incidents.v1',
    read: function () {
      try {
        var raw = window.localStorage.getItem(this.key);
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    },
    /* Writes stay closed until the client approves saving. The database itself
       is ready and enforces access by role, so flipping db.writesEnabled is the
       only change needed once sign-in and the last field lists are agreed. */
    write: function (payload) {
      if (!CONFIG.db.writesEnabled) throw new Error('Saving is switched off in the configuration.');
      return DB.createIncident(payload);
    },
    /* Read path against the project. Requires a signed-in user with a staff
       role; anonymous requests are refused by the database itself. */
    remote: function (table) {
      var db = CONFIG.db;
      return window.fetch(db.supabaseUrl + '/rest/v1/' + (table || db.table) + '?select=*', {
        headers: {
          apikey: db.supabaseAnonKey,
          Authorization: 'Bearer ' + db.supabaseAnonKey
        }
      }).then(function (r) {
        if (!r.ok) { throw new Error('Database refused the request (' + r.status + ').'); }
        return r.json();
      });
    },
    /* Accounts come from the profiles table once sign-in exists. Nothing is
       hard-coded: this is the one place the team list is read from. */
    listTeam: function () {
      return [];
    },
    /* The risk register comes from the risks table once sign-in exists. */
    listRisks: function () {
      return [];
    },
    /* Locations come from the locations table once sign-in exists. */
    listLocations: function () {
      return [];
    },
    list: function () {
      if (CONFIG.db.mode === 'supabase') {
        return DB.rows.slice();
      }
      return this.read().slice().sort(function (a, b) {
        return String(b.created_at).localeCompare(String(a.created_at));
      });
    }
  };

  var previewOn = false;

  /* Envelope-only sample rows for layout review. They carry no incident detail,
     because the forms have no fields yet. Nothing here is saved. */
  function sampleRecords() {
    var out = [];
    var today = new Date();
    var plan = [
      ['theft', 0], ['fire', 0], ['theft', 0], ['sabotage', 1], ['theft', 1],
      ['fire', 1], ['theft', 2], ['theft', 2], ['sabotage', 2], ['theft', 3],
      ['fire', 3], ['theft', 4], ['sabotage', 4], ['theft', 5], ['theft', 6],
      ['fire', 6], ['theft', 8], ['sabotage', 9]
    ];
    var seq = { THF: 0, SAB: 0, FIR: 0 };
    var statuses = ['closed', 'pending', 'closed', 'closed', 'pending'];
    plan.forEach(function (p, i) {
      var type = INCIDENT_TYPES.filter(function (t) { return t.id === p[0]; })[0];
      var d = new Date(today.getFullYear(), today.getMonth() - p[1], Math.min(26, 3 + ((i * 7) % 22)));
      seq[type.code] += 1;
      out.push({
        id: type.code + '-' + d.getFullYear() + '-' + String(seq[type.code]).padStart(4, '0'),
        type: type.id,
        status: statuses[i % statuses.length],
        title: (type.id === 'theft' ? 'Tools taken from the store room'
              : type.id === 'fire'  ? 'Smoke in the loading bay'
              : 'Cable cut at the perimeter fence') + ' ' + seq[type.code],
        created_at: d.toISOString(),
        narrative: p[0] === 'theft'
          ? 'The duty officer was called to the store room at 21:40 by the night supervisor. ' +
            'The door had been forced and the tool cabinet was open.\n\n' +
            'Two angle grinders and a box of hand tools were missing. The supervisor confirmed the cabinet was locked at 18:00 and the keys stayed in the office safe.\n\n' +
            'The area was sealed, the shift change was stopped and the police were called at 22:05. The camera covering the corridor is being reviewed.'
          : '',
        sample: true
      });
    });
    return out;
  }

  function records() {
    var rows = previewOn ? sampleRecords() : Store.list();
    var session = AUTH.session();
    var isDeputy = session && session.role === 'deputy_security_manager';
    if (!isDeputy) return rows;
    /* A sensitive type is visible only to the manager and the people on the
       case; a deputy sees his own records only. */
    return rows.filter(function (r) {
      var t = typeOf(r.type);
      return !(t && t.sensitive);
    });
  }

  /* The address an account signs in with. A username is still what the person
     types; this is only what the identity provider stores. */
  var ACCOUNT_DOMAIN = 'smao-app.com';

  /* A typed name beside the reference it resolves to. The name stays exactly
     as it was written on the record; the reference opens the record it points
     at. Where nothing resolved, the name is shown plainly. */
  function xref(kind, id, text) {
    var label = esc(text || '—');
    if (!id) return label;
    var href = kind === 'person' ? '#/people/' + encodeURIComponent(id)
      : kind === 'shift' ? '#/roster'
      : '#/locations/' + encodeURIComponent(id);
    return '<a class="xref" href="' + href + '" title="Open the ' + kind + ' record">' + label + '</a>';
  }

  function typeOf(id) {
    return INCIDENT_TYPES.filter(function (t) { return t.id === id; })[0] || null;
  }
  /* The taxonomy, as the database holds it. */
  /* One section, one flow: the main category, then the subcategory, then the
     form for it, all on the Security incident screen. */
  var INCPICK = { main: '', sub: '' };
  function cats() { return DB.categories || []; }
  function mainCats() { return cats().filter(function (c) { return !c.parent_id; }); }
  function subsOf(id) { return cats().filter(function (c) { return c.parent_id === id; }); }
  function subByCode(code) {
    return cats().filter(function (c) { return c.code === String(code || '').toUpperCase(); })[0] || null;
  }
  function catById(id) { return cats().filter(function (c) { return c.id === id; })[0] || null; }

  function computeStats(rows) {
    var s = {
      total: rows.length,
      byType: INCIDENT_TYPES.reduce(function (acc, t) { acc[t.id] = 0; return acc; }, {}),
      byStatus: { pending: 0, closed: 0 },
      months: [],
      thisMonth: 0,
      last30: 0
    };
    var now = new Date();
    var cq = CLOCK().parts(now);
    var monthKeys = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(Date.UTC(cq.y, cq.m - 1 - i, 1));
      monthKeys.push({ key: d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'),
                       label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), count: 0 });
    }
    var cutoff = new Date(now.getTime() - 30 * 864e5);
    rows.forEach(function (r) {
      if (s.byType[r.type] !== undefined) s.byType[r.type] += 1;
      /* Draft, submitted and in review are all open work. Counting a status
         called "pending" left every submitted report in neither bucket. */
      if (r.status === 'closed') s.byStatus.closed += 1;
      else s.byStatus.pending += 1;
      var d = new Date(r.created_at);
      if (isNaN(d)) return;
      var k = CLOCK().monthKey(r.created_at);
      var m = monthKeys.filter(function (x) { return x.key === k; })[0];
      if (m) m.count += 1;
      if (k === cq.dayKey.slice(0, 7)) s.thisMonth += 1;
      if (d >= cutoff) s.last30 += 1;
    });
    s.months = monthKeys;
    /* The register's own counts, when the database has answered: a list read
       a page at a time must never become the source of a total. */
    var srv = DB.incidentCounts;
    if (srv) {
      if (typeof srv.total === 'number') s.total = srv.total;
      if (typeof srv.open === 'number') s.byStatus = { pending: srv.open, closed: srv.closed || 0 };
      if (typeof srv.this_month === 'number') s.thisMonth = srv.this_month;
      if (typeof srv.last_30 === 'number') s.last30 = srv.last_30;
      if (srv.by_type) Object.keys(srv.by_type).forEach(function (k) {
        if (s.byType[k] !== undefined) s.byType[k] = srv.by_type[k];
      });
      if (srv.months && srv.months.length) {
        s.months = srv.months.map(function (m) {
          var d = new Date(m.key + '-01T00:00:00Z');
          return { key: m.key, label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), count: m.count };
        });
      }
    }
    return s;
  }

  /* -------------------------------------------------------------- helpers */

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(id, cls) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') +
           '><use href="#' + id + '"/></svg>';
  }
  /* One clock for the whole system: every stamp on screen and on paper is the
     site's own time, Africa/Cairo, with the offset stated. See assets/clock.js */
  function CLOCK() { return window.SMAO_CLOCK; }
  function fmtDate(iso) { return CLOCK().fmtDate(iso); }
  function fmtStamp(iso) { return CLOCK().fmtStamp(iso); }
  function statusChip(st) {
    var m = STATUS[st] || { label: '—', cls: '' };
    return '<span class="chip ' + m.cls + '">' + esc(m.label) + '</span>';
  }
  function typeTag(id) {
    var t = typeOf(id);
    if (!t) return '—';
    return '<span class="t-type t-' + t.cls + '"><span class="swatch"></span>' + esc(t.name) + '</span>';
  }
  function previewChip() {
    return previewOn ? '<span class="chip sample"><span class="dot"></span>Sample data — not saved</span>' : '';
  }
  function emptyState(title, text, iconId) {
    return '<div class="empty"><div class="ei">' + icon(iconId || 'i-report') + '</div>' +
      '<h4>' + esc(title) + '</h4><p>' + esc(text) + '</p></div>';
  }

  /* --------------------------------------------------------------- router */

  var ROUTES = [
    { re: /^\/?$/,                  view: viewHome,        nav: 'home',        title: 'Home',
      crumb: ['Home'] },
    { re: /^\/incidents$/,          view: viewIncidents,   nav: 'incidents',   title: 'Security incident report',
      crumb: ['Security incident report'] },
    { re: /^\/incidents\/edit\/([^\/]+)$/, view: viewDraftEdit, nav: 'incidents', title: 'Edit draft',
      crumb: ['Workspace', 'Security incident report', 'Edit draft'] },
    { re: /^\/incidents\/new\/([A-Za-z0-9]+)$/, view: viewForm, nav: 'incidents', title: 'Incident form',
      crumb: ['Security incident report', 'Form'] },
    { re: /^\/incidents\/record\/([^\/]+)$/, view: viewIncidentRecord, nav: 'incidents', title: 'Incident record',
      crumb: ['Security incident report', 'Record'] },
    { re: /^\/incidents\/all$/,     view: viewAllIncidents, nav: 'incidents',  title: 'All incidents',
      crumb: ['Security incident report', 'All incidents'] },
    { re: /^\/login$/,             view: viewLogin,       nav: '',            title: 'Sign in',
      crumb: ['Sign in'] },
    { re: /^\/risk\/dashboard$/,    view: viewRiskDashboard, nav: 'risk',      title: 'Risk dashboard',
      crumb: ['Risk', 'Risk dashboard'] },
    { re: /^\/permissions$/,        view: viewPermissions, nav: 'permissions', title: 'Security permissions',
      crumb: ['Permissions'] },
    { re: /^\/permissions\/record\/([^\/]+)$/, view: viewPermissionRecord, nav: 'permissions', title: 'Permission record',
      crumb: ['Permissions', 'Record'] },
    { re: /^\/permissions\/edit\/([^\/]+)$/, view: viewPermissionEdit, nav: 'permissions', title: 'Edit permission',
      crumb: ['Permissions', 'Edit'] },
    { re: /^\/permissions\/(entry|exit|labour|vehicle|in|out)$/, view: viewPermission, nav: 'permissions', title: 'Security permission',
      crumb: ['Permissions', 'Form'] },
    { re: /^\/roster(\/\d{4}-\d{2}-\d{2})?$/, view: viewRoster, nav: 'roster', title: 'Daily roster',
      crumb: ['Workspace', 'Daily roster'] },
    { re: /^\/emergency(\/.*)?$/,   view: viewEmergency,    nav: 'emergency',   title: 'Emergency plans',
      crumb: ['Workspace', 'Emergency plans'] },
    { re: /^\/password$/,          view: viewPassword,     nav: 'password',    title: 'My password',
      crumb: ['Account', 'My password'] },
    { re: /^\/policy(\/.*)?$/,      view: viewPolicy,      nav: 'policy',      title: 'Policies and procedures',
      crumb: ['Workspace', 'Policies and procedures'] },
    { re: /^\/locations\/([^\/]+)$/, view: viewZone,      nav: 'locations',   title: 'Zone',
      crumb: ['Settings', 'Zones', 'Zone'] },
    { re: /^\/locations$/,          view: viewLocations,   nav: 'locations',   title: 'Zones',
      crumb: ['Settings', 'Zones'] },
    { re: /^\/keys(\/.*)?$/,       view: viewKeys,        nav: 'keys',        title: 'Keys Management',
      crumb: ['Workspace', 'Keys Management'] },
    { re: /^\/inspections$/,        view: viewInspections, nav: 'inspections', title: 'Inspections',
      crumb: ['Workspace', 'Inspections'] },
    { re: /^\/people(\/.*)?$/,      view: viewPeople,     nav: 'people',      title: 'People and their history',
      crumb: ['Workspace', 'People and their history'] },
    { re: /^\/risk\/([a-z_]+)$/,     view: viewRiskReg,    nav: 'risk',        title: 'Risk Management',
      crumb: ['Workspace', 'Risk Management'] },
    { re: /^\/supply(\/.*)?$/,      view: viewSupply,     nav: 'supply',      title: 'Supply chain',
      crumb: ['Workspace', 'Supply chain'] },
    { re: /^\/audits(\/.*)?$/,      view: viewAudits,     nav: 'audits',      title: 'Audits',
      crumb: ['Workspace', 'Audits'] },
    { re: /^\/assets(\/.*)?$/,      view: viewAssets,     nav: 'assets',      title: 'Business and assets',
      crumb: ['Workspace', 'Business and assets'] },
    { re: /^\/lean(\/.*)?$/,        view: viewLean,       nav: 'lean',        title: 'Lean',
      crumb: ['Workspace', 'Lean'] },
    { re: /^\/permits$/,            view: function (p) { return window.SMAO_REGS.view('permits')(); },
      nav: 'manpower', title: 'Permits', crumb: ['People management', 'Permits'] },
    { re: /^\/training$/,           view: function (p) { return window.SMAO_REGS.view('training')(); },
      nav: 'manpower', title: 'Training and certifications', crumb: ['People management', 'Training and certifications'] },
    { re: /^\/compliance$/,         view: function (p) { return window.SMAO_REGS.view('compliance')(); },
      nav: 'manpower', title: 'Compliance', crumb: ['People management', 'Compliance'] },
    { re: /^\/leave$/,              view: function (p) { return window.SMAO_REGS.view('leave')(); },
      nav: 'manpower', title: 'Leave and absence', crumb: ['People management', 'Leave and absence'] },
    { re: /^\/emergency-contacts$/, view: function (p) { return window.SMAO_REGS.view('emergency-contacts')(); },
      nav: 'manpower', title: 'Emergency contacts', crumb: ['People management', 'Emergency contacts'] },
    { re: /^\/(permits|training|compliance|leave|emergency-contacts)\/record\/([^\/]+)$/,
      view: function (p) { return window.SMAO_REGS.record(p[1], p[2]); },
      nav: 'manpower', title: 'Record', crumb: ['People management', 'Record'] },
    { re: /^\/(permits|training|compliance|leave|emergency-contacts)\/edit\/([^\/]+)$/,
      view: function (p) { return window.SMAO_REGS.edit(p[1], p[2]); },
      nav: 'manpower', title: 'Edit record', crumb: ['People management', 'Edit record'] },
    { re: /^\/messages(\/.*)?$/,     view: viewMessages,   nav: 'messages',    title: 'Messages',
      crumb: ['Workspace', 'Messages'] },
    { re: /^\/soon\/([a-z-]+)$/,     view: viewSoon,       nav: 'soon',        title: 'In progress',
      crumb: ['Workspace', 'In progress'] },
    { re: /^\/reports\/inventory$/, view: viewKeys,        nav: 'inventory',   title: 'General inventory report',
      crumb: ['Reports', 'General inventory report'] },
    { re: /^\/due$/,              view: viewDue,        nav: 'due',         title: 'The next 60 days',
      crumb: ['Output', 'The next 60 days'] },
    { re: /^\/export$/,           view: viewExport,     nav: 'export',      title: 'Yearly export',
      crumb: ['Output', 'Yearly export'] },
    { re: /^\/attendance(\/\d{4}(\/\d{1,2})?)?$/, view: viewHR, nav: 'attendance', title: 'Attendance',
      crumb: ['Workspace', 'Attendance'] },
    { re: /^\/logbook(\/manage|\/all)?$/, view: viewLogbook, nav: 'logbook', title: 'Shift logbook',
      crumb: ['Activities', 'Shift logbook'] },
    { re: /^\/handover(\/report)?$/, view: viewHandover, nav: 'logbook', title: 'Shift handover record',
      crumb: ['Activities', 'Shift handover'] },
    { re: /^\/manpower(\/.*)?$/,    view: viewHR, nav: 'manpower',   title: 'Project staff management',
      crumb: ['Workspace', 'Project staff management'] },
    { re: /^\/reports\/risk$/,      view: viewRiskReport,  nav: 'riskreport',  title: 'Risk report',
      crumb: ['Reports', 'Risk report'] },
    { re: /^\/risk\/new$/,          view: viewRiskForm,    nav: 'risk',        title: 'New risk',
      crumb: ['Risk', 'New risk'] },
    { re: /^\/risk$/,               view: viewRisks,       nav: 'risk',        title: 'Risk Assessment',
      crumb: ['Risk', 'Risk Assessment'] },
    { re: /^\/hierarchy$/,          view: viewHierarchyByTitle,   nav: 'hierarchy',   title: 'Hierarchy',
      crumb: ['Team', 'Hierarchy'] },
    { re: /^\/users\/([^/]+)$/,      view: viewAccount,     nav: 'users',       title: 'Account',
      crumb: ['Team', 'Users & accounts', 'Account'] },
    { re: /^\/users$/,              view: viewUsers,       nav: 'users',       title: 'Users & accounts',
      crumb: ['Team', 'Users & accounts'] },
    { re: /^\/dashboard$/,          view: viewDashboard,   nav: 'dashboard',   title: 'Dashboard',
      crumb: ['Dashboard'] },
    { re: /^\/reports\/individual$/,  view: viewIndividual,  nav: 'individual',  title: 'Individual report',
      crumb: ['Reports', 'Individual report'] },
    { re: /^\/reports\/all-incidents$/, view: viewAllIncidentReports, nav: 'allreports', title: 'All incident reports',
      crumb: ['Output', 'All incident reports'] },
    { re: /^\/reports\/monthly$/, view: viewMonthlyIncidents, nav: 'monthly', title: 'Monthly incidents',
      crumb: ['Output', 'Monthly incidents'] },
    { re: /^\/reports\/turnover$/, view: viewTurnover, nav: 'turnover', title: 'Monthly turnover',
      crumb: ['Output', 'Monthly turnover'] },
    { re: /^\/reports\/statistical$/, view: viewStatistical, nav: 'statistical', title: 'Statistical report',
      crumb: ['Reports', 'Statistical report'] }
  ];

  var lastCrumbExtra = null;

  /* ------------------------------------------------------------- downloads */

  /* The documents travel with the app as base64 so they download from any
     static host, with no server to call. */
  function saveBlob(bytes, filename, mime) {
    var blob = new Blob([bytes], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function b64Bytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function loadScript(src, done) {
    var s = document.createElement('script');
    s.src = src;
    s.onload = done;
    document.head.appendChild(s);
  }

  function downloadBlankForm(type) {
    var go = function () {
      var b64 = (window.SMAO_PDF || {})[type];
      if (!b64) return;
      saveBlob(b64Bytes(b64), type + '-form.pdf', 'application/pdf');
    };
    if ((window.SMAO_PDF || {})[type]) return go();
    loadScript('forms/pdf-' + type + '.js', go);
  }

  /* --------------------------------------------------------------- sign in */

  /* Nothing in this app renders before a session exists. The check is here,
     in one place, so every route is behind it. */
  /* ------------------------------------------------------- the honest fetch
     Two shapes this app must never get wrong: a save attempted with no
     connection, and a write the database accepted but changed nothing because
     the row was not ours to change. Both are refusals and both say so. */
  (function () {
    var native = window.fetch.bind(window);
    window.SMAO_OFFLINE = false;
    window.fetch = function (url, opts) {
      var u = String(url || ''), o = opts || {};
      var isDb = u.indexOf('/rest/v1/') >= 0;
      var write = (o.method || 'GET').toUpperCase() !== 'GET';
      if (isDb && !navigator.onLine) {
        return Promise.reject(new Error('There is no connection. Nothing was saved.'));
      }
      if (isDb && write) {
        o = Object.assign({}, o, { headers: Object.assign({}, o.headers || {}) });
        /* ask the database to hand the rows back, so zero rows can be seen */
        o.headers.Prefer = String(o.headers.Prefer || 'return=minimal')
          .replace('return=minimal', 'return=representation');
        if (!o.headers.Prefer) o.headers.Prefer = 'return=representation';
      }
      var method = (o.method || 'GET').toUpperCase();
      return native(u, o).then(function (r) {
        /* A delete that matched nothing is not a refusal: there was nothing to
           remove. Only an insert or an update that changed no row is reported. */
        if (!isDb || !write || !r.ok || method === 'DELETE') return r;
        return r.clone().text().then(function (t) {
          var rows = null;
          try { rows = t ? JSON.parse(t) : []; } catch (e) { rows = null; }
          if (Array.isArray(rows) && rows.length === 0) {
            throw new Error('Nothing was changed. You may not have permission to change that record.');
          }
          return r;
        });
      });
    };
  })();

  var AUTH = {
    key: 'smao.session.v1',
    session: function () {
      try { return JSON.parse(window.sessionStorage.getItem(this.key) || 'null'); } catch (e) { return null; }
    },
    accounts: function () { return window.SMAO_ACCOUNTS || []; },
    b64Bytes: function (b64) {
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    },
    hash: function (password, saltB64, iterations) {
      var enc = new TextEncoder();
      return window.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
        .then(function (k) {
          return window.crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: AUTH.b64Bytes(saltB64), iterations: iterations || 210000, hash: 'SHA-256' }, k, 256);
        })
        .then(function (bits) {
          var b = new Uint8Array(bits), s = '';
          for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
          return btoa(s);
        });
    },
    /* Sign-in is the database's job now: the username becomes
       <username>@smao.local and the password is checked by Supabase Auth, which
       hands back a token every read and write carries. The local hash list is
       only a fallback for when the network itself is down. */
    signIn: function (username, password) {
      var typed = String(username || '').trim().toLowerCase();
      /* The person types the username or the address the account signs in with;
         either one resolves to the same account. */
      var given = typed.indexOf('@') >= 0 ? typed : '';
      var want = given ? given.split('@')[0] : typed;
      var db = CONFIG.db;
      var domains = [ACCOUNT_DOMAIN, 'smao.local'];
      if (db.mode === 'supabase' && db.supabaseUrl) {
        var attempt = function (i) {
          return window.fetch(db.supabaseUrl + '/auth/v1/token?grant_type=password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: db.supabaseAnonKey },
            body: JSON.stringify({ email: given || (want + '@' + domains[i]), password: password })
          }).then(function (r) {
            if (r.status === 400 || r.status === 401) {
              return (i + 1 < domains.length) ? attempt(i + 1) : null;
            }
            if (!r.ok) throw new Error('offline');
            return r.json();
          });
        };
        return attempt(0).then(function (j) {
          if (!j) return null;
          var uid = j.user && j.user.id;
          var auth = { apikey: db.supabaseAnonKey, Authorization: 'Bearer ' + j.access_token };
          return window.fetch(db.supabaseUrl + '/rest/v1/profiles?select=username,full_name,role,person_code&id=eq.' + uid, {
            headers: auth
          }).then(function (r2) { return r2.ok ? r2.json() : []; }).then(function (rows) {
            var p = (rows && rows[0]) || {};
            /* A person who is suspended or has left keeps no way in, even if the
               login itself still exists. Profiles with no person are not touched. */
            if (!p.person_code) return p;
            /* read through a definer function: the person's own status row is
               hidden from them by the same rule that blocks them */
            return window.fetch(db.supabaseUrl + '/rest/v1/rpc/smao_my_person_status', {
              method: 'POST',
              headers: { apikey: db.supabaseAnonKey, Authorization: 'Bearer ' + j.access_token, 'Content-Type': 'application/json' },
              body: '{}'
            }).then(function (r3) { return r3.ok ? r3.text() : '"active"'; }).then(function (t3) {
              var st = 'active';
              try { st = JSON.parse(t3); } catch (e) { st = String(t3).replace(/"/g, '') || 'active'; }
              if (st && st !== 'active') return { blocked: st };
              return p;
            });
          }).then(function (p) {
            if (p && p.blocked) return p;
            var session = {
              username: p.username || want,
              name: p.full_name || want,
              role: p.role || 'administrator',
              uid: uid,
              token: j.access_token,
              refresh: j.refresh_token,
              expires: Date.now() + ((j.expires_in || 3600) * 1000) - 60000,
              at: new Date().toISOString()
            };
            try { window.sessionStorage.setItem(AUTH.key, JSON.stringify(session)); } catch (e) {}
            return session;
          });
        }).catch(function () { return AUTH.signInLocal(want, password); });
      }
      return AUTH.signInLocal(want, password);
    },
    signInLocal: function (want, password) {
      var hit = AUTH.accounts().filter(function (a) {
        return String(a.username).toLowerCase() === want;
      })[0];
      if (!hit) return Promise.resolve(null);
      return AUTH.hash(password, hit.salt, hit.iterations).then(function (got) {
        if (got !== hit.hash) return null;
        var session = { username: hit.username, name: hit.name, role: hit.role, at: new Date().toISOString() };
        try { window.sessionStorage.setItem(AUTH.key, JSON.stringify(session)); } catch (e) {}
        return session;
      });
    },
    /* A fresh token when the old one is close to expiring. */
    fresh: function () {
      var s = AUTH.session();
      if (!s || !s.refresh) return Promise.resolve(s);
      if (s.expires && Date.now() < s.expires) return Promise.resolve(s);
      var db = CONFIG.db;
      return window.fetch(db.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: db.supabaseAnonKey },
        body: JSON.stringify({ refresh_token: s.refresh })
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.access_token) return s;
        s.token = j.access_token; s.refresh = j.refresh_token || s.refresh;
        s.expires = Date.now() + ((j.expires_in || 3600) * 1000) - 60000;
        try { window.sessionStorage.setItem(AUTH.key, JSON.stringify(s)); } catch (e) {}
        return s;
      }).catch(function () { return s; });
    },
    signOut: function () {
      try { window.sessionStorage.removeItem(this.key); } catch (e) {}
    }
  };

  function viewLogin() {
    return {
      title: 'Sign in',
      html: '<div class="login-wrap"><div class="login-card">' +
          '<div class="login-brand"><div><strong class="login-name">' + esc(CONFIG.appName) + '</strong>' +
            '<span class="login-slogan">' + esc(CONFIG.slogan || '') + '</span>' +
            '<em>' + esc(CONFIG.subName || '') + '</em></div>' +
          '<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8l18 6.6v15.2C50 41 42.4 50.6 32 54.4 21.6 50.6 14 41 14 29.8V14.6z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><circle cx="32" cy="29" r="4.4" fill="#1d4ed8"/><path d="M32 33.4v9" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg></span></div>' +
          '<div class="who who-login"><span><b>Project</b> National Sky</span>'
            + '<span><b>Service provider</b> Musanda Security Services</span></div>' +
          '<h1>Sign in</h1>' +
          '<div class="login-form">' +
            '<div class="login-err" id="li-err" role="alert"></div>' +
            '<div class="fld"><label class="f-lbl" for="li-user">Username or email</label>' +
              '<input class="inp" id="li-user" type="text" autocomplete="username" autocapitalize="none"></div>' +
            '<div class="fld"><label class="f-lbl" for="li-pass">Password</label>' +
              '<input class="inp" id="li-pass" type="password" autocomplete="current-password"></div>' +
            '<button class="btn btn-accent login-btn" data-action="sign-in">Sign in</button>' +
          '</div>' +
        '</div></div>',
      actions: ''
    };
  }

  function route() {
    var path = (location.hash || '#/').replace(/^#/, '') || '/';
    if (!/^\/incidents\/edit\//.test(path)) editingDraft = null;
    var match = null, params = null;
    for (var i = 0; i < ROUTES.length; i++) {
      var m = path.match(ROUTES[i].re);
      if (m) { match = ROUTES[i]; params = m; break; }
    }
    if (!match) { location.replace('#/'); return; }

    var session = AUTH.session();
    if (!session && path !== '/login') { location.replace('#/login'); return; }
    if (session && path === '/login') { location.replace('#/'); return; }

    document.body.classList.toggle('signed-out', !session);

    var out = (session && match.nav && !canSee(match.nav)) ? notAllowed(match.nav) : match.view(params);
    document.getElementById('view').innerHTML = out.html;
    demoteSummaries(document.getElementById('view'));
    document.getElementById('view').focus({ preventScroll: true });

    var crumbs = (lastCrumbExtra || match.crumb).slice();
    lastCrumbExtra = null;
    document.getElementById('crumbs').innerHTML = renderCrumbs(crumbs);
    var top = out.actions || '';
    if (session) {
      top += '<button class="btn btn-sm no-print" data-action="print-page" title="Print this screen, or save it as a PDF">' +
        icon('i-print') + 'Print or save as PDF</button>';
      top += '<span class="bell-slot" id="bell-slot"></span>' +
        '<span class="user-chip"><span class="uc-name">' + esc(session.name) + '</span>' +
        '<span class="uc-role">' + esc(ROLE_LABEL[session.role] || session.role) + '</span>' +
        '<button class="btn btn-sm btn-ghost" data-action="sign-out">Sign out</button></span>';
    }
    document.getElementById('topbar-actions').innerHTML = top;
    if (window.SMAO_MSG) window.SMAO_MSG.mount();

    var navEl = document.querySelector('.nav');
    Array.prototype.forEach.call(document.querySelectorAll('.nav a'), function (a) {
      var sec = a.getAttribute('data-nav');
      a.hidden = !!(session && sec && !canSee(sec));
      if (a.getAttribute('data-nav') === match.nav && !a.hidden) {
        a.setAttribute('aria-current', 'page');
        /* Keep the section you are in visible in a list longer than the screen. */
        if (a.scrollIntoView) { try { a.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
      } else a.removeAttribute('aria-current');
    });
    if (navEl) {
      var label = null, shown = 0;
      Array.prototype.forEach.call(navEl.children, function (el) {
        if (el.tagName === 'P') {
          if (label) label.hidden = shown === 0;
          label = el; shown = 0;
        } else if (el.tagName === 'A' && !el.hidden) { shown += 1; }
      });
      if (label) label.hidden = shown === 0;
    }

    var pageTitle = out.title || match.title;
    document.title = pageTitle + ' · ' + CONFIG.appName;
    window.scrollTo(0, 0);
    if (out.after) out.after();
  }

  function renderCrumbs(items) {
    return items.map(function (c, i) {
      var last = i === items.length - 1;
      return (i ? '<span class="sep">/</span>' : '') +
        (last ? '<span class="here">' + esc(c) + '</span>' : esc(c));
    }).join('');
  }
  function crumbsFor(list) { lastCrumbExtra = list; }

  function go(hash) { location.hash = hash; }

  /* ---------------------------------------------------------------- views */

  /* ------------------------------------------------------------ accounts */

  /* Until sign-in is switched on there are no real accounts, so the team
     screens show example people, marked as examples everywhere they appear. */
  var TEAM_EXAMPLES = [
    { id: 'ex-1', name: 'Example Deputy 1', email: 'deputy1@example.com', role: 'deputy_security_manager', example: true },
    { id: 'ex-2', name: 'Example Deputy 2', email: 'deputy2@example.com', role: 'deputy_security_manager', example: true },
    { id: 'ex-3', name: 'Example Deputy 3', email: 'deputy3@example.com', role: 'deputy_security_manager', example: true },
    { id: 'ex-4', name: 'Example Security Manager', email: 'manager@example.com', role: 'security_manager', example: true }
  ];

  var ROLE_LABEL = {
    security_manager: 'Security Manager',
    deputy_security_manager: 'Deputy Security Manager',
    administrator: 'Administrator',
    admin: 'Administrator',
    supervisor: 'Shift supervisor',
    security_officer: 'Security officer',
    operation_manager: 'Operations Manager',
    general_manager_operations: 'General Manager – Operations',
    ceo: 'CEO'
  };

  /* ------------------------------------------------------- what a role opens
     The menu is built from this, and route() refuses a section the role does not
     hold, so typing the URL does not get round it. */
  var SECTION_LABEL = {
    home: 'Home', incidents: 'Security incident report', locations: 'Zones', keys: 'Keys Management',
    inspections: 'Inspections', people: 'People and their history', export: 'Yearly export',
    roster: 'Daily roster',
    permissions: 'Security permissions', risk: 'Risk Assessment', hierarchy: 'Hierarchy',
    users: 'Users & accounts', manpower: 'Project staff management', attendance: 'Attendance', dashboard: 'Dashboard',
    inventory: 'General inventory report', riskreport: 'Risk report', individual: 'Individual report',
    statistical: 'Statistical report', allreports: 'All incident reports', monthly: 'Monthly incidents',
    turnover: 'Monthly turnover', due: 'The next 60 days · expiry list',
    policy: 'Policies and procedures',
    emergency: 'Emergency plans',
    supply: 'Supply chain',
    audits: 'Audits',
    assets: 'Business and assets',
    lean: 'Lean',
    password: 'My password'
  };

  var ROLE_SECTIONS = {
    security_manager: '*',
    /* keys and the staff register are closed to the deputy at the database too,
       so their sections come off the menu with them */
    deputy_security_manager: ['home', 'incidents', 'locations', 'permissions', 'risk', 'hierarchy',
      'roster', 'dashboard', 'inventory', 'riskreport', 'individual', 'statistical', 'allreports', 'logbook',
      'monthly', 'turnover', 'policy', 'emergency', 'due', 'inspections', 'people', 'export', 'supply', 'audits', 'assets', 'lean', 'password'],
    admin: ['home', 'permissions', 'manpower', 'attendance', 'roster', 'logbook', 'policy', 'emergency', 'due', 'inspections', 'people', 'export', 'supply', 'audits', 'assets', 'lean', 'password'],
    administrator: ['home', 'permissions', 'manpower', 'attendance', 'roster', 'logbook', 'policy', 'emergency', 'due', 'inspections', 'people', 'export', 'supply', 'audits', 'assets', 'lean', 'password'],
    supervisor: ['home', 'roster', 'logbook', 'policy', 'emergency', 'due', 'inspections', 'people', 'export', 'supply', 'audits', 'assets', 'lean', 'password'],
    security_officer: ['home'],
    /* The three levels above the Security Manager approve, so they hold the
       screens an approval is given from: policies, supply requests, emergency
       plans and the hierarchy. Nothing operational. */
    operation_manager: ['home', 'policy', 'supply', 'emergency', 'hierarchy', 'password'],
    general_manager_operations: ['home', 'policy', 'supply', 'emergency', 'hierarchy', 'password'],
    ceo: ['home', 'policy', 'supply', 'emergency', 'hierarchy', 'password']
  };

  function canSee(sec) {
    var s = AUTH.session();
    if (!s) return false;
    /* Every signed-in user reads his own messages and his own notifications. */
    if (sec === 'messages') return true;
    var allow = ROLE_SECTIONS[s.role];
    if (allow === '*') return true;
    if (!allow) return false;
    return allow.indexOf(sec) >= 0;
  }
  function roleLabel(role) { return ROLE_LABEL[role] || role; }

  function notAllowed(sec) {
    var s = AUTH.session() || { name: '', role: '' };
    return {
      title: 'Not allowed',
      html: '<div class="page-head"><div><p class="eyebrow">Access</p><h1>Not allowed</h1>' +
          '<p class="lede">' + esc(SECTION_LABEL[sec] || 'This section') + ' is not open to the ' +
          esc(roleLabel(s.role)) + ' account. Ask the Security Manager if you need it.</p></div>' +
          '<div class="actions"><a class="btn" href="#/">Back to Home</a></div></div>' +
        '<section class="card"><div class="card-body"><p class="small muted">Signed in as ' + esc(s.name) +
          ' · ' + esc(roleLabel(s.role)) + '. The page refuses this itself, not only the menu.</p></div></section>',
      actions: ''
    };
  }

  /* Offline the registers cannot be read. What is on screen must not be the
     example rows wearing the register's clothes: an empty register and the red
     strip are the truth, eight example keys are not. */
  function dbUnreadable() {
    return !!(CONFIG.db && CONFIG.db.mode === 'supabase' && !navigator.onLine);
  }

  function team() {
    if (dbUnreadable()) return { people: [], example: false };
    var real = Store.listTeam();
    if (real && real.length) return { people: real, example: false };
    return { people: TEAM_EXAMPLES, example: true };
  }

  function initials(name) {
    return String(name || '?').trim().charAt(0).toUpperCase();
  }

  function exampleChip() { return '<span class="chip">Example accounts</span>'; }

  /* ----------------------------------------------------------- hierarchy */
  /* The chart is drawn from the accounts that exist, so it cannot drift from
     the Users & accounts screen: one node per account, the Security Manager on
     top, each Deputy on the same level under him, the Administrator below with
     the two registers he keeps. Clicking a node opens that account. */
  /* Examples are sample accounts, not people on the reporting line. The switch
     starts off so the whole picture is visible, and can hide them. */
  var hierHideExamples = false;

  function hierStatus(a) {
    if (a.archived) return { label: 'Archived', cls: 'is-off' };
    if (a.disabled) return { label: 'Disabled', cls: 'is-off' };
    if (a.example) return { label: 'Example account', cls: 'is-ex' };
    return { label: 'Active', cls: 'is-on' };
  }

  function hierNode(a, cls) {
    var st = hierStatus(a);
    var role = ROLE_LABEL[a.role] || a.role;
    return '<a class="org-card ' + cls + '" href="#/users/' + encodeURIComponent(a.id) + '" title="Open ' + esc(a.name) + '">' +
      '<span class="org-av">' + esc(initials(a.name || a.username)) + '</span>' +
      '<span class="org-txt"><span class="org-n">' + esc(a.name || a.username) + '</span>' +
      '<span class="org-r">' + esc(role) + '</span></span>' +
      '<span class="org-st ' + st.cls + '">' + esc(st.label) + '</span>' +
    '</a>';
  }

  /* A person on the chart who has no account of their own: a supervisor or an
     officer. Plain card, not a link, because there is nothing behind it. */
  function hierPerson(name, sub, cls, placeholder) {
    return '<div class="org-card ' + cls + '">' +
      '<span class="org-av">' + esc(initials(name)) + '</span>' +
      '<span class="org-txt"><span class="org-n">' + esc(name) + '</span>' +
      '<span class="org-r">' + esc(sub) + '</span></span>' +
      (placeholder ? '<span class="org-st is-pending">Placeholder</span>' : '') +
    '</div>';
  }

  function hierEmpty(title, note) {
    return '<div class="org-card is-empty"><span class="org-txt"><span class="org-n">' + esc(title) + '</span>' +
      '<span class="org-r">' + esc(note) + '</span></span></div>';
  }

  /* ------------------------------------------------------------ shifts
     Three shifts, defined once. Every screen that shows a shift reads this
     list, so the hours can never disagree between the roster and the report. */
  /* Fallback only: the hours live in the shifts table in the database, and the
     app reads them from there. This list is used only if that read fails, and
     it is kept in step with the table by hand. */
  var SHIFTS = [
    { code: 'AM',    name: 'Morning',   starts: '07:00', ends: '15:00' },
    { code: 'PM',    name: 'Evening',   starts: '15:00', ends: '23:00' },
    { code: 'NIGHT', name: 'Overnight', starts: '23:00', ends: '07:00' },
    { code: 'DAY',   name: 'Day work',  starts: '09:00', ends: '17:00' }
  ];
  /* Day work is the shift the chain above the Security Manager sits on, so its
     card carries their posts as well. */
  var SHIFT_POSTS = [['manager', 'Security Manager'], ['deputy', 'Deputy manager'], ['supervisor', 'Shift supervisor'],
    ['ceo', 'CEO'], ['gm', 'GM Operations'], ['om', 'Operations Manager']];

  function shiftList() {
    var rows = (DB.shifts && DB.shifts.length) ? DB.shifts : SHIFTS;
    return rows.map(function (s) {
      return { code: s.code, name: s.name,
               starts: s.starts_at || s.starts || '', ends: s.ends_at || s.ends || '' };
    });
  }
  function shiftHours(s) { return s.starts + '–' + s.ends; }
  /* The day the hierarchy reads: the newest roster day on the register, so the
     chart shows a real shift rather than an empty today. */
  function latestRosterDay() {
    var days = (DB.roster || []).map(function (r) { return r.roster_date; }).filter(Boolean).sort();
    return days.length ? days[days.length - 1] : localISO(new Date());
  }
  /* The working day: the day the running shift belongs to. Before 07:00 the
     overnight shift that started yesterday is still on duty, so the roster,
     the logbook and the handover all have to agree on yesterday. */
  function workingDayISO() {
    return CLOCK().shiftNow().day;
  }
  function localISO(d) {
    var t = (d instanceof Date) ? d.getTime() : NaN;
    if (isNaN(t)) return CLOCK().today();
    return CLOCK().parts(d).dayKey;
  }
  function dayTitle(iso) {
    return CLOCK().fmtDayName(String(iso).slice(0, 10));
  }
  function shiftTeamRow(code, role) {
    var hit = null;
    (DB.shiftTeam || []).forEach(function (r) { if (r.shift_code === code && r.role === role) hit = r; });
    return hit;
  }
  /* One roster day, read from the database when it is not in the window the
     app holds. Nothing is capped: any day can be opened, however old. */
  DB.dayLoaded = DB.dayLoaded || {};
  function loadRosterDay(iso, then) {
    if (DB.dayLoaded[iso]) { if (then) then(); return Promise.resolve(); }
    DB.dayLoaded[iso] = true;
    var sess = AUTH.session();
    if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve();
    return AUTH.fresh().then(function (s2) {
      return Promise.all([
        window.fetch(DB.url('roster_entries?select=*&roster_date=eq.' + iso), { headers: DB.h(s2) }),
        window.fetch(DB.url('roster_days?select=*&roster_date=eq.' + iso), { headers: DB.h(s2) })
      ]);
    }).then(function (rs) {
      return Promise.all(rs.map(function (r) { return r.ok ? r.json() : []; }));
    }).then(function (out) {
      var have = {};
      (DB.roster || []).forEach(function (r) { have[r.id] = 1; });
      (out[0] || []).forEach(function (r) { if (!have[r.id]) DB.roster.push(r); });
      var haveDay = {};
      (DB.rosterDays || []).forEach(function (r) { haveDay[r.roster_date + r.shift_code] = 1; });
      (out[1] || []).forEach(function (r) { if (!haveDay[r.roster_date + r.shift_code]) DB.rosterDays.push(r); });
      if (then) then();
    }).catch(function () { if (then) then(); });
  }

  function dayOfficers(iso, code) {
    return (DB.roster || []).filter(function (r) {
      return r.roster_date === iso && r.shift_code === code && (r.role || 'officer') === 'officer';
    });
  }
  function rosterFullName(p) { return [p.first_name || p.name, p.middle_name || p.middle, p.family_name || p.family].filter(Boolean).join(' ') || p.name || p.code; }
  function rosterMatchPerson(v) {
    var q = String(v || '').trim().toLowerCase();
    if (!q) return null;
    var byCode = null, byName = null;
    (DB.people || []).forEach(function (p) {
      if (p.code && q.indexOf(String(p.code).toLowerCase()) === 0) byCode = p;
      else if (rosterFullName(p).toLowerCase() === q) byName = p;
    });
    return byCode || byName;
  }
  function canFillRoster() {
    var s = AUTH.session();
    return !!s && (s.role === 'security_manager' || s.role === 'administrator' ||
                   s.role === 'admin' || s.role === 'supervisor');
  }
  function canApproveRoster() {
    var s = AUTH.session();
    return !!s && s.role === 'deputy_security_manager';
  }
  function dayState(iso, code) {
    var hit = null;
    (DB.rosterDays || []).forEach(function (r) { if (r.roster_date === iso && r.shift_code === code) hit = r; });
    return hit || { status: 'draft' };
  }
  var STATUS_CHIP = {
    draft: '<span class="chip">Draft</span>',
    submitted: '<span class="chip warn">Waiting for the deputy</span>',
    approved: '<span class="chip ok">Approved</span>'
  };

  /* Officers are picked from the Manpower register, so the roster, the
     attendance and the logbook all point at the same person. A name that is not
     on the register can still go on a shift as a placeholder. */
  function officerPicker(shiftCode, rostered) {
    var already = {};
    rostered.forEach(function (o) { if (o.person_code) already[String(o.person_name).toLowerCase()] = true; });
    var people = (DB.people || []).filter(function (p) {
      if (p.archived || p.resigned_on) return false;
      /* A suspended officer stays on the register but is not offered for a shift. */
      if (p.status === 'suspended' || p.status === 'resigned') return false;
      if (!/officer/i.test(String(p.role || ''))) return false;
      /* An officer belongs to a shift: the picker offers the officers of this
         shift, plus anyone who has no shift set yet. */
      return !p.shift_code || p.shift_code === shiftCode;
    }).map(function (p) {
      var nm = [p.first_name, p.middle_name, p.family_name].filter(Boolean).join(' ') || p.name || p.code;
      return { name: nm, code: p.code };
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (!people.length) return '<p class="small muted" style="margin:4px 0" hidden>Nobody on the staff register yet.</p>';
    return people.map(function (p) {
      var on = !!already[p.name.toLowerCase()];
      return '<label class="ros-pick-row"><input type="checkbox" data-ros-pick="' + shiftCode + '" value="' + esc(p.name) +
        '" data-code="' + esc(p.code || '') + '"' + (on ? ' checked' : '') + '> <span>' + esc(p.name) +
        (p.code ? ' <span class="mono small muted">' + esc(p.code) + '</span>' : '') + '</span></label>';
    }).join('');
  }

  function viewRoster(params) {
    /* The route hands back the whole segment, slash and all: "/2027-01-01".
       Left as it was, every dated roster address crashed the screen. */
    var iso = String(params[1] || '').replace(/^\//, '') || workingDayISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso = workingDayISO();
    var admin = canFillRoster();
    var shifts = shiftList();
    var day = new Date(iso + 'T00:00:00');
    var prev = localISO(new Date(day.getTime() - 86400000));
    var next = localISO(new Date(day.getTime() + 86400000));
    var today = workingDayISO();
    crumbsFor(['Workspace', 'Daily roster']);
    /* A day outside the window the app holds is read from the database, then
       the screen is painted again with it. */
    if (!DB.dayLoaded[iso] && !(DB.roster || []).some(function (r) { return r.roster_date === iso; })) {
      window.setTimeout(function () { loadRosterDay(iso, function () { route(); }); }, 0);
    }

    var cards = shifts.map(function (sh) {
      var officers = dayOfficers(iso, sh.code);
      var posts = SHIFT_POSTS.map(function (post) {
        if (post[0] === 'manager' && sh.code !== 'AM' && sh.code !== 'DAY') return '';
        if (['ceo', 'gm', 'om'].indexOf(post[0]) >= 0 && sh.code !== 'DAY') return '';
        var row = shiftTeamRow(sh.code, post[0]);
        var name = row ? row.person_name : 'Not set';
        var tag = row && row.placeholder ? '<span class="chip">placeholder</span>' : '';
        return '<li class="ros-post"><span class="ros-role">' + esc(post[1]) + '</span>' +
          '<span class="ros-who">' + esc(name) + tag + '</span></li>';
      }).join('');

      var officerList = officers.length
        ? '<ul class="ros-officers">' + officers.map(function (o) {
            return '<li>' + esc(o.person_name) +
              (o.person_code
                ? ' <span class="mono small muted">' + esc(o.person_code) + '</span>'
                : ' <span class="chip warn">not on the staff register</span>') + '</li>';
          }).join('') + '</ul>'
        : '<p class="small muted" style="margin:6px 0 0" hidden>No officers rostered on this shift yet.</p>';

      var st = dayState(iso, sh.code);
      var approvedNote = st.status === 'approved'
        ? '<p class="small muted" style="margin:8px 0 0">Approved by ' + esc(st.approved_by || 'the deputy manager') +
          (st.approved_at ? ' on ' + esc(fmtStamp(st.approved_at)) : '') + '.</p>'
        : (st.status === 'submitted' && st.submitted_by
            ? '<p class="small muted" style="margin:8px 0 0">Sent for approval by ' + esc(st.submitted_by) +
              (st.submitted_at ? ' on ' + esc(fmtStamp(st.submitted_at)) : '') + '.</p>'
            : '');
      var approveBtn = (canApproveRoster() && st.status === 'submitted')
        ? '<button class="btn btn-sm btn-accent" data-action="roster-approve" data-shift="' + sh.code + '" data-date="' + iso + '">' +
          icon('i-check') + 'Approve this shift</button>'
        : '';
      var submitBtn = (admin && st.status !== 'submitted' && st.status !== 'approved')
        ? '<button class="btn btn-sm" data-action="roster-submit" data-shift="' + sh.code + '" data-date="' + iso + '">Send for approval</button>'
        : '';

      var editor = admin ? (
        '<div class="ros-edit no-print">' +
          (sh.code === 'AM'
            ? '<label class="f-lbl" for="ros-' + sh.code + '-manager">Security Manager</label>' +
              '<input class="inp" id="ros-' + sh.code + '-manager" type="text" autocomplete="off" value="' +
              esc((shiftTeamRow(sh.code, 'manager') || {}).person_name || '') + '">'
            : '') +
          '<label class="f-lbl" for="ros-' + sh.code + '-deputy">Deputy manager</label>' +
          '<input class="inp" id="ros-' + sh.code + '-deputy" type="text" autocomplete="off" value="' +
          esc((shiftTeamRow(sh.code, 'deputy') || {}).person_name || '') + '">' +
          '<label class="f-lbl" for="ros-' + sh.code + '-supervisor">Shift supervisor</label>' +
          '<input class="inp" id="ros-' + sh.code + '-supervisor" type="text" autocomplete="off" value="' +
          esc((shiftTeamRow(sh.code, 'supervisor') || {}).person_name || '') + '">' +
          '<div class="f-lbl">Officers on this shift</div>' +
          '<div class="ros-pick" data-shift-pick="' + sh.code + '">' + officerPicker(sh.code, officers) + '</div>' +
          '<label class="f-lbl" for="ros-' + sh.code + '-placeholder">Or a placeholder, not on the staff register</label>' +
          '<input class="inp" id="ros-' + sh.code + '-placeholder" type="text" autocomplete="off" placeholder="e.g. Officer C (placeholder)" value="' +
          esc(officers.filter(function (o) { return !o.person_code; }).map(function (o) { return o.person_name; }).join(', ')) + '">' +
          '<div class="ros-actions">' +
          '<button class="btn btn-sm btn-accent" data-action="roster-save" data-shift="' + sh.code + '" data-date="' + iso + '">' +
          icon('i-check') + 'Save this shift</button>' + submitBtn + approveBtn + '</div>' +
        '</div>') : ('<div class="ros-edit no-print">' + approveBtn + '</div>');

      var depName = ((shiftTeamRow(sh.code, 'deputy') || {}).person_name || '');
      var supName = ((shiftTeamRow(sh.code, 'supervisor') || {}).person_name || '');

      return '<section class="card ros-card"><div class="card-head"><div><h2>' + esc(sh.name) + ' shift</h2>' +
        '<div class="sub">' + esc(shiftHours(sh)) + ' · ' + officers.length + (officers.length === 1 ? ' officer' : ' officers') +
          (depName ? ' · deputy ' + esc(depName) : '') + (supName ? ' · supervisor ' + esc(supName) : '') + '</div></div>' +
        '<div class="right"><span class="chip">' + esc(sh.code) + '</span> ' + (STATUS_CHIP[st.status] || '') + '</div></div>' +
        '<div class="card-body"><ul class="ros-posts">' + posts + '</ul>' +
        '<div class="ros-off-head">Officers</div>' + officerList + approvedNote + editor + '</div></section>';
    }).join('');

    var total = shifts.reduce(function (n, sh) { return n + dayOfficers(iso, sh.code).length; }, 0);
    var placeholders = (DB.shiftTeam || []).filter(function (r) { return r.placeholder; }).length;

    return {
      title: 'Daily roster',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p><h1>Daily roster</h1>' +
          '<p class="lede">Who is on which shift on a given day. Three shifts, each with its supervisor, ' +
          'its deputy manager and the officers on duty. The Security Manager sits on the morning shift. ' +
          (admin ? 'You can change any of it here.' : 'The administrator controls the roster; this view is read only.') +
          '</p></div><div class="actions">' +
          '<a class="btn" href="#/roster/' + prev + '">' + icon('i-back') + 'Previous day</a>' +
          '<a class="btn" href="#/roster/' + today + '">Today</a>' +
          '<a class="btn" href="#/roster/' + next + '">Next day' + '</a></div></div>' +
        '<div class="notice info" hidden>' + icon('i-report') +
          '<div><strong>' + esc(dayTitle(iso)) + ' · ' + total + (total === 1 ? ' officer' : ' officers') + ' across three shifts</strong>' +
          '<p>The shifts are defined once: ' + shifts.map(function (sh) { return esc(sh.name) + ' ' + esc(shiftHours(sh)); }).join(' · ') +
          '. The standing team is set per shift, and the officers are set per day.' +
          (placeholders ? ' ' + placeholders + ' post' + (placeholders === 1 ? ' is' : 's are') + ' still a placeholder, waiting for a name.' : '') +
          '</p></div></div>' +
        '<div class="ros-grid">' + cards + '</div>',
      actions: ''
    };
  }

  /* A summary line inside a card head turns the head into a strip. It is moved
     into the card as a plain small line, so nothing is lost and no row is spent
     on it. */
  function demoteSummaries(root) {
    if (!root) return;
    var subs = [].slice.call(root.querySelectorAll('.card-head .sub'));
    subs.forEach(function (el) {
      var card = el.closest ? el.closest('.card') : null;
      if (!card) return;
      var words = (el.textContent || '').trim();
      if (!words) { if (el.parentNode) el.parentNode.removeChild(el); return; }
      var foot = card.querySelector('.card-foot');
      var line = document.createElement('span');
      line.className = 'small muted';
      line.textContent = words;
      if (foot) {
        if (foot.textContent.trim()) foot.appendChild(document.createTextNode(' · '));
        foot.appendChild(line);
      } else {
        var body = card.querySelector('.card-body');
        if (!body) { el.parentNode.removeChild(el); return; }
        var p = document.createElement('p');
        p.className = 'small muted';
        p.style.marginTop = '10px';
        p.textContent = words;
        body.appendChild(p);
      }
      if (el.parentNode) el.parentNode.removeChild(el);
    });
  }
  /* ------------------------------------------------- hierarchy by title
     The chart is drawn from the staff register, not from the sign-ins, in the
     order he set: Executive Director, GM Operations, Operations Manager,
     Security Manager, Deputy Security Manager, Shift Supervisor, then that
     shift's officers. Add a person with a title and a shift and they appear
     here at once, under their title and inside their shift. */
  var TITLE_LEVELS = [
    { key: 'ed',  label: 'CEO',                      re: /chief executive|^ceo$|executive director/i },
    { key: 'gm',  label: 'GM Operations',           re: /gm operations|general manager/i },
    { key: 'om',  label: 'Operations Manager',      re: /operations? manager/i },
    { key: 'sm',  label: 'Security Manager',        re: /security manager/i },
    { key: 'dep', label: 'Deputy Security Manager', re: /deputy/i },
    { key: 'sup', label: 'Shift Supervisor',        re: /supervisor/i },
    { key: 'off', label: 'Security Officer',        re: /officer/i }
  ];
  function titleLevel(role) {
    var r = String(role || '');
    /* "Deputy Security Manager" contains "Security Manager", so the deputy is
       matched before the manager and never lands on the manager's level. */
    var dep = null;
    for (var j = 0; j < TITLE_LEVELS.length; j++) if (TITLE_LEVELS[j].key === 'dep') dep = TITLE_LEVELS[j];
    if (dep && /deputy/i.test(r)) return dep;
    for (var i = 0; i < TITLE_LEVELS.length; i++) {
      if (TITLE_LEVELS[i].key === 'dep') continue;
      if (TITLE_LEVELS[i].re.test(r)) return TITLE_LEVELS[i];
    }
    return null;
  }
  function staffNameOf(p) {
    return [p.first_name, p.middle_name, p.family_name].filter(Boolean).join(' ') || p.name || p.code || '';
  }
  function shiftLabelOf(code) {
    if (!code) return '';
    var hit = shiftList().filter(function (s) { return s.code === code; })[0];
    return hit ? hit.name : code;
  }

  function viewHierarchyByTitle() {
    var H_CSS = '<style id="ht-style">' +
      '.oc-tools{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-bottom:10px}' +
      '.oc-scroll{overflow:auto;padding:10px 6px 20px;border:1px solid var(--line);border-radius:12px;background:#fff}' +
      '.oc-zoom{transform-origin:top left;display:inline-block;min-width:100%}' +
      '.oc-tree{display:flex;flex-direction:column;align-items:center;padding:4px 14px 0}' +
      '.oc-node{background:#fff;border:1px solid #cfd8e3;border-radius:10px;padding:8px 12px;min-width:170px;max-width:220px;text-align:center;box-shadow:0 1px 2px rgba(15,26,43,.06)}' +
      '.oc-node .n{font-size:12.5px;font-weight:700;color:#0f1a2b;line-height:1.25}' +
      '.oc-node .p{font-size:10px;color:#64748b;margin-top:2px;text-transform:uppercase;letter-spacing:.05em;font-weight:700}' +
      '.oc-node .c{display:inline-block;margin-top:4px;font-size:9.5px;padding:1px 6px;border-radius:999px;background:#eef6ee;color:#2f6b3a;font-weight:700}' +
      '.oc-node .k{display:block;margin-top:3px;font-size:9.5px;color:#94a3b8;font-family:ui-monospace,monospace}' +
      '.oc-node.is-empty{border-style:dashed;background:#fbfcfe}.oc-node.is-empty .n{color:#8b99ab}' +
      '.oc-node.is-top{background:#0f1a2b;border-color:#0f1a2b}.oc-node.is-top .n{color:#fff}.oc-node.is-top .p{color:#b9c6d6}.oc-node.is-top .k{color:#94a3b8}' +
      '.oc-children{display:flex;justify-content:center;align-items:flex-start;gap:16px;position:relative;padding-top:26px}' +
      '.oc-children:before{content:"";position:absolute;top:0;left:50%;width:1px;height:26px;background:#cfd8e3}' +
      '.oc-children>.oc-child{position:relative;padding-top:22px;display:flex;flex-direction:column;align-items:center}' +
      '.oc-children>.oc-child::before{content:"";position:absolute;top:0;left:0;right:0;border-top:1px solid #cfd8e3}' +
      '.oc-children>.oc-child:first-child::before{left:50%}' +
      '.oc-children>.oc-child:last-child::before{right:50%}' +
      '.oc-children>.oc-child::after{content:"";position:absolute;top:0;left:50%;width:1px;height:22px;background:#cfd8e3}' +
      '.oc-children>.oc-child.only::before{border-top:none}' +
      '.oc-branch{border:1px solid #cfd8e3;border-radius:12px;padding:10px 12px 12px;background:#fbfcfe;display:flex;flex-direction:column;align-items:center;gap:8px}' +
      '.oc-branch-h{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:4px 12px;border-radius:999px;color:#fff;white-space:nowrap}' +
      '.oc-branch-s{font-size:10.5px;color:#64748b;text-align:center}' +
      '.oc-branch.is-am{border-color:#c7d2fe}.oc-branch.is-am .oc-branch-h{background:#1e3a8a}' +
      '.oc-branch.is-pm{border-color:#99f6e4}.oc-branch.is-pm .oc-branch-h{background:#0f766e}' +
      '.oc-branch.is-night{border-color:#ddd6fe}.oc-branch.is-night .oc-branch-h{background:#5b21b6}' +
      '.oc-tier{display:flex;flex-direction:column;align-items:center;gap:6px}' +
      '.oc-tier-h{font-size:9px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#94a3b8}' +
      '.oc-officers{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:560px}' +
      '.oc-node.is-officer{min-width:142px;max-width:168px;padding:6px 9px}' +
      '.oc-node.is-officer .n{font-size:11.5px}' +
      /* Day work is not one of the three 24-hour shifts: its cards carry their
         own colour so they stand out in the chart. */
      '.oc-node.is-day{border:2px solid #0e7490;background:#ecfeff}' +
      '.oc-node.is-day .n{color:#0e7490}' +
      '.oc-node.is-day .c{background:#0e7490;color:#fff}' +
      '.oc-out{margin-top:18px}' +
      '@media print{@page{size:A3 landscape;margin:10mm}.oc-tools{display:none}.oc-scroll{overflow:visible;border:none;padding:0}.oc-zoom{transform:none!important}}' +
      '</style>';

    function hNode(p, opts) {
      opts = opts || {};
      var cls = 'oc-node' + (opts.cls ? ' ' + opts.cls : '') + (p.shift_code === 'DAY' ? ' is-day' : '');
      var shift = p.shift_code ? '<span class="c">' + esc(shiftLabelOf(p.shift_code)) + '</span>' : '';
      var susp = p.status === 'suspended' ? '<span class="c" style="background:#fef3c7;color:#92400e">Suspended</span>' : '';
      return '<div class="' + cls + '">' +
        '<div class="n">' + esc(staffNameOf(p)) + '</div>' +
        '<div class="p">' + esc(opts.title || p.role || '') + '</div>' +
        shift + susp +
        (p.code ? '<span class="k">' + esc(p.code) + '</span>' : '') +
      '</div>';
    }
    function hOpen(label) {
      return '<div class="oc-node is-empty"><div class="n">Position open</div>' +
        '<div class="p">' + esc(label) + '</div></div>';
    }

    /* The titles, in his order, from the titles table. If that read has not
       landed, the seven seeded titles stand in for it. */
    var titles = (DB.titles && DB.titles.length) ? DB.titles : TITLE_LEVELS.map(function (l, i) {
      return { name: l.label, sort_order: (i + 1) * 10,
               scope: (l.key === 'ed' || l.key === 'gm' || l.key === 'om' || l.key === 'sm') ? 'chain' : 'shift' };
    });
    var chainTitles = titles.filter(function (t) { return t.scope === 'chain'; });
    var shiftTitles = titles.filter(function (t) { return t.scope !== 'chain'; });
    /* Day work is not a branch in the chart: only the three 24-hour shifts
       hang under the Security Manager as branches. The posts on Day work sit
       under him as leaves of their own. */
    var chartShifts = shiftList().filter(function (sh) { return sh.code !== 'DAY'; });
    var onChart = {};
    chartShifts.forEach(function (sh) { onChart[sh.code] = true; });

    var people = (DB.people || []).filter(function (p) {
      return !p.archived && !p.resigned_on && p.status !== 'resigned';
    });
    function sameTitle(p, name) {
      return String(p.role || '').trim().toLowerCase() === String(name || '').trim().toLowerCase();
    }
    function ofTitle(name, shiftCode) {
      return people.filter(function (p) {
        if (!sameTitle(p, name)) return false;
        if (shiftCode === null) return true;
        return (p.shift_code || '') === shiftCode;
      });
    }
    var known = {};
    titles.forEach(function (t) { known[String(t.name).toLowerCase()] = true; });
    var loose = people.filter(function (p) {
      if (!known[String(p.role || '').toLowerCase()]) return true;
      var t = titles.filter(function (x) { return sameTitle(p, x.name); })[0];
      return t && t.scope !== 'chain' && !onChart[p.shift_code || ''];
    });

    function chainLevel(t) {
      var list = ofTitle(t.name, null);
      if (!list.length) return hOpen(t.name);
      return list.map(function (p) { return hNode(p, { title: t.name }); }).join('');
    }

    var branches = chartShifts.map(function (sh) {
      var key = /night|n$/i.test(sh.code) ? 'is-night' : (/pm|even|e$/i.test(sh.code) ? 'is-pm' : 'is-am');
      var tiers = shiftTitles.map(function (t) {
        var list = ofTitle(t.name, sh.code);
        var body = list.length
          ? '<div class="oc-officers">' + list.map(function (p) { return hNode(p, { cls: 'is-officer', title: t.name }); }).join('') + '</div>'
          : hOpen(t.name);
        return '<div class="oc-tier"><div class="oc-tier-h">' + esc(t.name) + '</div>' + body + '</div>';
      }).join('');
      var count = people.filter(function (p) { return (p.shift_code || '') === sh.code; }).length;
      return '<div class="oc-child"><div class="oc-branch ' + key + '">' +
        '<div class="oc-branch-h">' + esc(sh.name) + '</div>' +
        '<div class="oc-branch-s">' + esc(shiftHours(sh)) + ' · ' + count + ' on shift</div>' +
        (count ? tiers : '<div class="oc-node is-officer is-empty"><div class="n">Nobody on this shift</div></div>') +
      '</div></div>';
    }).join('');

    /* The chain: each chain title in his order, nested under the one above. */
    /* Built from the bottom up: the last title in his order sits innermost,
       right above the shifts, and each title above it wraps it. So the CEO is
       the top of the chart and the Security Manager is the last one above the
       shifts. */
    /* The shifts hang under the Security Manager, whatever sits below him in
       the chain: a title under him is a leaf of its own, not the stem the
       shifts are tied to. */
    var smAt = -1;
    for (var si = 0; si < chainTitles.length; si++) {
      if (/^security manager$/i.test(String(chainTitles[si].name || ''))) { smAt = si; break; }
    }
    if (smAt < 0) smAt = chainTitles.length - 1;
    var leaves = chainTitles.slice(smAt + 1).map(function (t) {
      return '<div class="oc-children"><div class="oc-child only">' + chainLevel(t) + '</div></div>';
    }).join('');
    var inner = '<div class="oc-children">' + branches + leaves + '</div>';
    for (var ci = smAt; ci >= 0; ci--) {
      inner = '<div class="oc-children"><div class="oc-child only">' + chainLevel(chainTitles[ci]) + inner + '</div></div>';
    }
    var chainHtml = '';

    var tree = H_CSS +
      '<div class="oc-tools no-print">' +
        '<button class="btn btn-sm" data-oc="out">−</button>' +
        '<button class="btn btn-sm" data-oc="in">+</button>' +
        '<button class="btn btn-sm btn-ghost" data-oc="fit">Fit</button>' +
        '<button class="btn btn-sm btn-ghost" data-oc="print">Print A3</button>' +
      '</div>' +
      '<div class="oc-scroll"><div class="oc-zoom" id="oc-zoom" style="transform:scale(1)"><div class="oc-tree">' +
        chainHtml + inner +
      '</div></div></div>';

    var outBox = '<section class="card oc-out"><div class="card-head"><div><h2>Not on a shift</h2></div>' +
        '<div class="right"><span class="chip">' + loose.length + '</span></div></div>' +
        '<div class="card-body"><div class="oc-officers no-stem" style="max-width:none;padding-top:0">' +
          (loose.length
            ? loose.map(function (p) { return hNode(p, { cls: 'is-officer' }); }).join('')
            : '<div class="oc-node is-officer is-empty"><div class="n">Everyone on the register is on the chart</div></div>') +
        '</div></div></section>';

    return {
      title: 'Hierarchy',
      html: '<div class="page-head"><div>' +
          '<p class="eyebrow">Team</p><h1>Hierarchy</h1>' +
        '</div><div class="actions"><a class="btn btn-ghost" href="#/manpower">' + icon('i-db') + 'Project staff management</a></div></div>' +
        tree + outBox
    };
  }

  function viewHierarchy() {
    function shown(a) { return !a.archived && !(hierHideExamples && a.example); }
    var ceos = ACCOUNTS.filter(function (a) { return a.role === 'ceo' && shown(a); });
    var gms = ACCOUNTS.filter(function (a) { return a.role === 'general_manager_operations' && shown(a); });
    var oms = ACCOUNTS.filter(function (a) { return a.role === 'operation_manager' && shown(a); });
    var managers = ACCOUNTS.filter(function (a) { return a.role === 'security_manager' && shown(a); });
    var admins = ACCOUNTS.filter(function (a) { return a.role === 'administrator' && shown(a); });
    var examplesShown = ACCOUNTS.filter(function (a) { return a.example && !a.archived; }).length;
    var archived = ACCOUNTS.filter(function (a) { return !!a.archived; });

    /* The chain runs down the roster, not across the roles: every shift has its
       own deputy and its own supervisor, and the officers of that shift hang
       under that supervisor and nobody else's. */
    var day = latestRosterDay();
    var shifts = shiftList();
    var branches = shifts.map(function (sh) {
      var dep = shiftTeamRow(sh.code, 'deputy') || {};
      var sup = shiftTeamRow(sh.code, 'supervisor') || {};
      var officers = day ? dayOfficers(day, sh.code) : [];
      return { shift: sh, dep: dep, sup: sup, officers: officers };
    });
    var assigned = {};
    branches.forEach(function (b) {
      b.officers.forEach(function (o) { assigned[String(o.person_name || '').trim().toLowerCase()] = true; });
    });
    var everyone = (DB.people || []).filter(function (p) {
      return !p.archived && /officer/i.test(String(p.role || ''));
    }).map(function (p) {
      var nm = [p.first_name, p.middle_name, p.family_name].filter(Boolean).join(' ') || p.name || p.code;
      return { name: nm, code: p.code };
    });
    var loose = everyone.filter(function (p) { return !assigned[String(p.name).trim().toLowerCase()]; });
    var officerTotal = branches.reduce(function (n, b) { return n + b.officers.length; }, 0);

    var OC_CSS = '<style id="oc-style">' +
      '.oc-tools{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-bottom:10px}' +
      '.oc-scroll{overflow:auto;padding:10px 6px 20px;border:1px solid var(--line);border-radius:12px;background:#fff}' +
      '.oc-zoom{transform-origin:top left;display:inline-block;min-width:100%}' +
      '.oc-tree{display:flex;flex-direction:column;align-items:center;padding:4px 14px 0}' +
      '.oc-node{background:#fff;border:1px solid #cfd8e3;border-radius:10px;padding:8px 12px;min-width:168px;max-width:210px;text-align:center;box-shadow:0 1px 2px rgba(15,26,43,.06)}' +
      '.oc-node .n{font-size:12.5px;font-weight:700;color:#0f1a2b;line-height:1.25}' +
      '.oc-node .p{font-size:10px;color:#64748b;margin-top:2px;text-transform:uppercase;letter-spacing:.05em;font-weight:700}' +
      '.oc-node .c{display:inline-block;margin-top:4px;font-size:9.5px;padding:1px 6px;border-radius:999px;background:#eef6ee;color:#2f6b3a;font-weight:700}' +
      '.oc-node.is-empty{border-style:dashed;background:#fbfcfe}.oc-node.is-empty .n{color:#8b99ab}' +
      '.oc-node.is-top{background:#0f1a2b;border-color:#0f1a2b}.oc-node.is-top .n{color:#fff}.oc-node.is-top .p{color:#b9c6d6}' +
      '.oc-children{display:flex;justify-content:center;align-items:flex-start;gap:16px;position:relative;padding-top:26px}' +
      '.oc-children:before{content:"";position:absolute;top:0;left:50%;width:1px;height:26px;background:#cfd8e3}' +
      '.oc-children>.oc-child{position:relative;padding-top:22px;display:flex;flex-direction:column;align-items:center}' +
      '.oc-children>.oc-child::before{content:"";position:absolute;top:0;left:0;right:0;border-top:1px solid #cfd8e3}' +
      '.oc-children>.oc-child:first-child::before{left:50%}' +
      '.oc-children>.oc-child:last-child::before{right:50%}' +
      '.oc-children>.oc-child::after{content:"";position:absolute;top:0;left:50%;width:1px;height:22px;background:#cfd8e3}' +
      '.oc-children>.oc-child.only::before{border-top:none}' +
      '.oc-branch{border:1px solid #cfd8e3;border-radius:12px;padding:10px 12px 12px;background:#fbfcfe;display:flex;flex-direction:column;align-items:center}' +
      '.oc-branch-h{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:4px 12px;border-radius:999px;color:#fff;white-space:nowrap}' +
      '.oc-branch-s{font-size:10.5px;color:#64748b;margin:6px 0 10px;text-align:center}' +
      '.oc-branch.is-am{border-color:#c7d2fe}.oc-branch.is-am .oc-branch-h{background:#1e3a8a}' +
      '.oc-branch.is-pm{border-color:#99f6e4}.oc-branch.is-pm .oc-branch-h{background:#0f766e}' +
      '.oc-branch.is-night{border-color:#ddd6fe}.oc-branch.is-night .oc-branch-h{background:#5b21b6}' +
      '.oc-officers{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:560px;padding-top:24px;position:relative}' +
      '.oc-officers:before{content:"";position:absolute;top:0;left:50%;width:1px;height:24px;background:#cfd8e3}' +
      '.oc-officers.no-stem:before{display:none}' +
      '.oc-node.is-officer{min-width:142px;max-width:168px;padding:6px 9px}' +
      '.oc-node.is-officer .n{font-size:11.5px}' +
      '.oc-out{margin-top:18px}' +
      '@media print{@page{size:A3 landscape;margin:10mm}.oc-tools{display:none}.oc-scroll{overflow:visible;border:none;padding:0}.oc-zoom{transform:none!important}}' +
      '</style>';

    function ocNode(name, post, opts) {
      opts = opts || {};
      var cls = 'oc-node' + (opts.cls ? ' ' + opts.cls : '') + (name ? '' : ' is-empty');
      return '<div class="' + cls + '"><div class="n">' + esc(name || opts.empty || 'Position open') + '</div>' +
        (post ? '<div class="p">' + esc(post) + '</div>' : '') +
        (opts.chip ? '<span class="c">' + esc(opts.chip) + '</span>' : '') + '</div>';
    }
    function ocAccount(a, post, cls) {
      return ocNode(a.name || a.username, post || (ROLE_LABEL[a.role] || a.role), { cls: cls, chip: a.archived ? 'Archived' : '' });
    }

    var branchCols = branches.map(function (b) {
      var key = /night|n$/i.test(b.shift.code) ? 'is-night' : (/pm|even|e$/i.test(b.shift.code) ? 'is-pm' : 'is-am');
      var offs = b.officers.slice(0, 12).map(function (o) {
        return ocNode(o.person_name || 'Officer', 'Security officer' + (o.person_code ? ' · ' + o.person_code : ''), { cls: 'is-officer' });
      }).join('');
      var more = b.officers.length > 12 ? '<div class="oc-node is-officer"><div class="n">+ ' + (b.officers.length - 12) + ' more</div><div class="p">Daily roster</div></div>' : '';
      return '<div class="oc-child"><div class="oc-branch ' + key + '">' +
        '<div class="oc-branch-h">' + esc(b.shift.name) + '</div>' +
        '<div class="oc-branch-s">' + esc(shiftHours(b.shift)) + ' · ' + b.officers.length + ' officer' + (b.officers.length === 1 ? '' : 's') + '</div>' +
        (b.dep.person_name ? ocNode(b.dep.person_name, 'Deputy Security Manager', { chip: b.dep.placeholder ? 'Placeholder' : '' })
                           : ocNode('', 'Deputy Security Manager', { empty: 'Deputy not set' })) +
        '<div class="oc-children"><div class="oc-child only">' +
          (b.sup.person_name ? ocNode(b.sup.person_name, 'Shift supervisor', { chip: b.sup.placeholder ? 'Placeholder' : '' })
                             : ocNode('', 'Shift supervisor', { empty: 'Supervisor not set' })) +
          '<div class="oc-officers">' + (b.officers.length ? offs + more : '<div class="oc-node is-officer is-empty"><div class="n">Nobody rostered</div></div>') + '</div>' +
        '</div></div>' +
      '</div></div>';
    }).join('');

    var tree = OC_CSS +
      '<div class="oc-tools no-print">' +
        '<button class="btn btn-sm" data-oc="out">−</button>' +
        '<button class="btn btn-sm" data-oc="in">+</button>' +
        '<button class="btn btn-sm btn-ghost" data-oc="fit">Fit</button>' +
        '<button class="btn btn-sm btn-ghost" data-oc="print">Print A3</button>' +
      '</div>' +
      '<div class="oc-scroll"><div class="oc-zoom" id="oc-zoom" style="transform:scale(1)"><div class="oc-tree">' +
        (ceos.length ? ceos.map(function (a) { return ocAccount(a, 'Executive Director', 'is-top'); }).join('')
          : ocNode('', 'Executive Director', { empty: 'Executive Director · position only', cls: 'is-top' })) +
        '<div class="oc-children"><div class="oc-child only">' +
          (gms.length ? gms.map(function (a) { return ocAccount(a, 'General Manager – Operations'); }).join('')
            : ocNode('', 'General Manager – Operations', { empty: 'General Manager – Operations' })) +
          '<div class="oc-children"><div class="oc-child only">' +
            (oms.length ? oms.map(function (a) { return ocAccount(a, 'Operations Manager'); }).join('')
              : ocNode('', 'Operations Manager', { empty: 'Operations Manager' })) +
            '<div class="oc-children"><div class="oc-child only">' +
              (managers.length ? managers.map(function (a) { return ocAccount(a, 'Security Manager'); }).join('')
                : ocNode('', 'Security Manager', { empty: 'Security Manager' })) +
              '<div class="oc-children">' + branchCols + '</div>' +
            '</div></div>' +
          '</div></div>' +
        '</div></div>' +
      '</div></div></div>';

    var outBox = '<section class="card oc-out"><div class="card-head"><div><h2>Not assigned to a shift</h2></div>' +
        '<div class="right"><span class="chip">' + loose.length + '</span></div></div>' +
        '<div class="card-body"><div class="oc-officers no-stem" style="max-width:none;padding-top:0">' +
          (loose.length
            ? loose.slice(0, 24).map(function (p2) { return ocNode(p2.name, 'Security officer' + (p2.code ? ' · ' + p2.code : ''), { cls: 'is-officer' }); }).join('') +
              (loose.length > 24 ? '<div class="oc-node is-officer is-empty"><div class="n">+ ' + (loose.length - 24) + ' more</div><div class="p">Manpower register</div></div>' : '')
            : '<div class="oc-node is-officer is-empty"><div class="n">Everyone on the register is on a shift</div></div>') +
        '</div></div></section>' +
      '<section class="card oc-out"><div class="card-head"><div><h2>Administrator</h2></div>' +
        '<div class="right"><span class="chip">manpower and attendance</span></div></div>' +
        '<div class="card-body"><div class="oc-officers no-stem" style="max-width:none;padding-top:0">' +
          (admins.length ? admins.map(function (a) { return ocAccount(a, 'Administrator'); }).join('')
            : ocNode('', 'Administrator', { empty: 'No Administrator yet' })) +
        '</div></div></section>';

    var summary = (ceos.length ? ceos.length + ' executive director · ' : '') +
      (gms.length ? gms.length + ' general manager · ' : '') +
      (oms.length ? oms.length + ' operations manager · ' : '') +
      managers.length + ' ' + (managers.length === 1 ? 'manager' : 'managers') + ' · ' +
      branches.length + ' shift branches · ' +
      officerTotal + ' security officer' + (officerTotal === 1 ? '' : 's') + ' on shift · ' +
      loose.length + ' not assigned · ' +
      admins.length + ' ' + (admins.length === 1 ? 'administrator' : 'administrators') +
      (archived.length ? ' · ' + archived.length + ' archived' : '');

    return {
      title: 'Hierarchy',
      html: '<div class="page-head"><div>' +
          '<p class="eyebrow">Team</p><h1>Hierarchy</h1>' +
          '<p class="lede">The chain of command as it stands: the Executive Director, the General Manager – Operations, the Operations Manager, then the Security Manager, then one branch for each shift. ' +
          'Inside a branch the deputy comes first, the shift supervisor under him, and only the security officers rostered on that shift. ' +
          'Anyone on the Manpower register who is not on a shift is listed apart.</p>' +
          '<p class="page-sub">' + esc(summary) + '</p>' +
        '</div><div class="actions"><a class="btn btn-ghost" href="#/users">' + icon('i-report') + 'Users &amp; accounts</a></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Reporting line</h2>' +
          '<div class="sub">' + esc(summary) + '</div></div>' +
          '<div class="right">' + (examplesShown
            ? '<button class="btn btn-sm btn-ghost" data-action="hier-examples">' +
              (hierHideExamples ? 'Show example accounts' : 'Hide example accounts') + '</button>'
            : '') +
            '<span class="chip ok">Built from the roster</span></div></div>' +
          '<div class="card-body">' + tree + '</div>' +
          '<div class="card-foot"><span class="small muted">Deputies and supervisors come from the Daily roster; the officers of each shift come from that day’s roster entries' +
            (day ? ' (' + esc(dayTitle(day)) + ')' : '') + '. The chart redraws as soon as the roster or an account changes. ' +
            (hierHideExamples ? 'Example accounts are hidden.' : 'Accounts marked as examples are sample rows, not people.') + '</span></div>' +
        '</section>' + outBox +
        (archived.length ? '<section class="card"><div class="card-head"><div><h2>Archived accounts</h2>' +
          '<div class="sub" hidden>Kept for the record, not in the reporting line</div></div></div>' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>' +
          archived.map(function (a) {
            return '<tr><td><strong>' + esc(a.name || a.username) + '</strong></td><td>' + esc(ROLE_LABEL[a.role] || a.role) + '</td>' +
              '<td><span class="chip">Archived</span></td>' +
              '<td class="right"><a class="btn btn-sm btn-ghost" href="#/users/' + encodeURIComponent(a.id) + '">Open</a></td></tr>';
          }).join('') + '</tbody></table></div></section>' : ''),
      actions: ''
    };
  }

  /* --------------------------------------------------------------- users */

  /* ------------------------------------------------------- users & accounts
     Accounts follow the client's rules:
       · the username is the first letter of the given name plus the family name
         (Hassan Ragab becomes Hragab), and case is not significant
       · the password is at least 8 characters, letters and digits
       · every account carries its own privileges, and only the Security Manager
         can change them. */
  var PRIVILEGES = [
    { id: 'incidents.view',   label: 'See incident reports',        group: 'Incidents' },
    { id: 'incidents.create', label: 'File an incident report',     group: 'Incidents' },
    { id: 'incidents.edit',   label: 'Edit or close an incident',   group: 'Incidents' },
    { id: 'risk.view',        label: 'See the risk register',       group: 'Risk' },
    { id: 'risk.edit',        label: 'Add and change risks',        group: 'Risk' },
    { id: 'keys.view',        label: 'See the key register',        group: 'Keys' },
    { id: 'keys.edit',        label: 'Update keys and issue them',  group: 'Keys' },
    { id: 'manpower.view',    label: 'See the staff register',      group: 'Project staff management' },
    { id: 'manpower.edit',    label: 'Add and change people',       group: 'Project staff management' },
    { id: 'attendance.view',  label: 'See attendance sheets',       group: 'Attendance' },
    { id: 'attendance.edit',  label: 'Enter and change attendance', group: 'Attendance' },
    { id: 'reports.view',     label: 'Open the reports',            group: 'Reports' },
    { id: 'reports.export',   label: 'Print and export documents',  group: 'Reports' },
    { id: 'sites.manage',     label: 'Manage the zones list',       group: 'Settings' },
    { id: 'users.manage',     label: 'Create accounts and set privileges', group: 'Settings' }
  ];

  /* Helframawy belongs to Hany himself: the Security Manager's own account, full
     privileges, and the name-combination generator steps around it. */
  var RESERVED_USERNAMES = ['helframawy'];

  var ACCOUNTS = [
    { id: 'acc-0', name: 'Hany Elframawy', username: 'helframawy', role: 'security_manager',
      privileges: PRIVILEGES.map(function (p) { return p.id; }), reserved: true },
    { id: 'acc-1', name: 'Hassan Ragab', username: 'hragab', role: 'security_manager',
      privileges: PRIVILEGES.map(function (p) { return p.id; }), example: true },
    { id: 'acc-3', name: 'Samir Adel', username: 'sadel', role: 'administrator',
      privileges: ['attendance.view', 'attendance.edit', 'manpower.edit', 'permissions.sign'], example: true },
    { id: 'acc-2', name: 'Omar Fahmy', username: 'ofahmy', role: 'deputy_security_manager',
      privileges: ['incidents.view', 'incidents.create', 'risk.view', 'keys.view', 'manpower.view',
                   'attendance.view', 'reports.view'], example: true }
  ];

  /* The accounts are rows in the profiles table. Until this runs, the list on
     the screen is the built-in example set; once a session exists the real
     accounts replace it, so what is listed is what can actually sign in. */
  function loadAccountsFromDb() {
    var session = AUTH.session();
    if (!session || !session.token || CONFIG.db.mode !== 'supabase') return Promise.resolve(false);
    return AUTH.fresh().then(function (s2) {
      return window.fetch(CONFIG.db.supabaseUrl + '/rest/v1/profiles?select=id,email,full_name,username,role,person_code&order=username', { headers: DB.h(s2) });
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
      if (!rows || !rows.length) return false;
      ACCOUNTS.length = 0;
      rows.forEach(function (p) {
        ACCOUNTS.push({ id: p.id, name: p.full_name || p.username || p.email || '', username: p.username || '',
          role: p.role, privileges: [], fromDb: true, personCode: p.person_code || '',
          reserved: String(p.username || '').toLowerCase() === 'helframawy' });
      });
      return true;
    }).catch(function () { return false; });
  }

  function usernameFor(fullName) {
    var parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) return '';
    var made = (parts[0].charAt(0) + parts[parts.length - 1]).toLowerCase();
    /* a reserved name is never handed out: the generator moves to the next one */
    if (RESERVED_USERNAMES.indexOf(made) !== -1) made = made + '2';
    return made;
  }
  function usernameTaken(name, exceptId) {
    var key = String(name || '').toLowerCase();
    if (RESERVED_USERNAMES.indexOf(key) !== -1) {
      var own = ACCOUNTS.filter(function (a) { return a.username.toLowerCase() === key; })[0];
      if (!own || own.id !== exceptId) return true;   /* reserved: never offered to anyone else */
    }
    return ACCOUNTS.some(function (a) { return a.username.toLowerCase() === key && a.id !== exceptId; });
  }
  function passwordRule(pw) {
    if (!pw || pw.length < 8) return 'At least 8 characters.';
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Letters and digits, both.';
    return '';
  }
  function canManageAccounts(session) {
    return !!session && (session.role === 'security_manager' || session.role === 'admin');
  }

  function privilegeList(checked, disabled) {
    var groups = [];
    PRIVILEGES.forEach(function (p) { if (groups.indexOf(p.group) === -1) groups.push(p.group); });
    return groups.map(function (g) {
      return '<div class="priv-group"><div class="priv-head">' + esc(g) + '</div>' +
        PRIVILEGES.filter(function (p) { return p.group === g; }).map(function (p) {
          var on = checked.indexOf(p.id) !== -1;
          return '<label class="priv"><input type="checkbox" data-priv="' + esc(p.id) + '"' + (on ? ' checked' : '') +
            (disabled ? ' disabled' : '') + '> <span>' + esc(p.label) + '</span></label>';
        }).join('') + '</div>';
    }).join('');
  }

  function viewUsers() {
    var session = AUTH.session();
    var canManage = canManageAccounts(session);
    var people = ((window.SMAO && window.SMAO.db && window.SMAO.db.people) || []).slice();
    var personByCode = {};
    people.forEach(function (p) { personByCode[p.code] = p; });
    var linked = {};
    ACCOUNTS.forEach(function (a) { if (a.personCode) linked[a.personCode] = true; });
    var free = people.filter(function (p) { return !linked[p.code] && (!p.status || p.status === 'active'); });
    var personCell = function (a) {
      if (!a.fromDb) return '<span class="small muted">example</span>';
      if (!a.personCode) return '<span class="chip pending">No person linked</span>';
      var p = personByCode[a.personCode];
      return p ? esc((p.first_name || '') + ' ' + (p.family_name || '')) + ' <span class="mono small muted">' + esc(p.code) + '</span>'
               : '<span class="chip pending">Linked to ' + esc(a.personCode) + ', not in the register</span>';
    };
    var rows = ACCOUNTS.map(function (a) {
      return '<tr><td><strong>' + esc(a.name) + '</strong></td>' +
        '<td class="mono">' + esc(a.username) + '</td>' +
        '<td>' + esc(ROLE_LABEL[a.role] || a.role) + '</td>' +
        '<td>' + personCell(a) + '</td>' +
        '<td class="num muted">' + (a.fromDb ? '<span class="small muted">set by the role</span>'
          : a.privileges.length + ' of ' + PRIVILEGES.length) + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/users/' + encodeURIComponent(a.id) + '">' +
          (canManage ? 'Privileges' : 'View') + '</a></td></tr>';
    }).join('');

    var createForm = '<section class="card"><div class="card-head"><div><h2>Create an account</h2>' +
        '<div class="sub">Only the Security Manager creates accounts and sets what each one can reach. ' +
          'The administrator keeps Project staff management and Attendance and their reports, and reports to the Security Manager.</div></div>' +
        '<div class="right">' + (canManage ? '<span class="chip ok">Allowed</span>' : '<span class="chip">Security Manager only</span>') + '</div></div>' +
      '<div class="card-body"><div class="f-grid">' +
        '<div class="fld"><label class="f-lbl" for="u-name">Full name</label>' +
          '<input class="inp" id="u-name" type="text" placeholder="Hassan Ragab"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint" hidden>The username follows the name: H for Hassan, plus Ragab.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-login">Username</label>' +
          '<input class="inp" id="u-login" type="text" placeholder="Hragab" autocapitalize="none"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint" id="u-login-note" hidden>Case does not matter: Hragab and hragab are the same account.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-pass">Password</label>' +
          '<input class="inp" id="u-pass" type="password" autocomplete="new-password"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint" hidden>8 characters or more, letters and digits.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-person">Person in the register</label>' +
          '<select class="inp" id="u-person"' + (canManage ? '' : ' disabled') + '>' +
          '<option value="">No person (a system account)</option>' +
          free.map(function (p) {
            return '<option value="' + esc(p.code) + '">' + esc((p.first_name || '') + ' ' + (p.family_name || '')) +
              ' · ' + esc(p.code) + '</option>';
          }).join('') + '</select>' +
          '<p class="f-hint">' + (free.length
            ? free.length + ' person' + (free.length === 1 ? '' : 's') + ' in the register without an account. Suspending or resigning a person takes their sign-in with it.'
            : 'Every person in the register already has an account, or the register is empty.') + '</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-role">Role</label><select class="inp" id="u-role"' + (canManage ? '' : ' disabled') + '>' +
          '<option value="deputy_security_manager">Deputy Security Manager</option>' +
          '<option value="security_manager">Security Manager</option>' +
          '<option value="administrator">Administrator</option>' +
          '<option value="supervisor">Shift supervisor</option>' +
          '<option value="security_officer">Security officer</option>' +
          '<option value="operation_manager">Operations Manager</option>' +
          '<option value="general_manager_operations">General Manager – Operations</option>' +
          '<option value="ceo">CEO</option></select></div>' +
      '</div>' +
      '<div class="priv-wrap"><div class="priv-title">Privileges for this account</div>' + privilegeList([], !canManage) + '</div>' +
      '<div class="u-err" id="u-err" role="alert"></div></div>' +
      '<div class="card-foot"><button class="btn btn-accent" data-action="account-create"' + (canManage ? '' : ' disabled') + '>Create the account</button>' +
      '<span class="small muted" hidden>The account is created in the database with its own sign-in, and the person can use it straight away.</span></div></section>';

    var matrix = '<section class="card"><div class="card-head"><div><h2>What each role can do</h2>' +
        '<div class="sub" hidden>Read from the same list the menu and the pages use, so it cannot drift</div></div>' +
        '<div class="right"><span class="chip ok">Enforced on every page</span></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Section</th>' +
        ['security_manager', 'deputy_security_manager', 'admin'].map(function (r) {
          return '<th class="num">' + esc(ROLE_LABEL[r] || r) + '</th>';
        }).join('') + '</tr></thead><tbody>' +
      Object.keys(SECTION_LABEL).map(function (sec) {
        return '<tr><td>' + esc(SECTION_LABEL[sec]) + '</td>' +
          ['security_manager', 'deputy_security_manager', 'admin'].map(function (r) {
            var allow = ROLE_SECTIONS[r];
            var ok = allow === '*' || (allow && allow.indexOf(sec) >= 0);
            return '<td class="num">' + (ok ? '<span class="chip ok">Yes</span>' : '<span class="chip">No</span>') + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="card-foot"><span class="small muted">A deputy creates an incident and submits it to the Security Manager, ' +
        'signs and prints permissions, and has no attendance. The Administrator keeps attendance, permissions and the staff register, ' +
        'and nothing else.</span></div></section>';

    return {
      title: 'Users & accounts',
      html: '<div class="page-head"><div><p class="eyebrow">Team</p><h1>Users &amp; accounts</h1>' +
          '<p class="lede">Each person has one account, its own username and its own privileges. The username is the first letter of the given name plus the family name, ' +
          'and case does not matter. Passwords are 8 characters or more, letters and digits. ' +
          '<strong>Helframawy</strong> is reserved for the Security Manager and is never given to anyone else.</p></div>' +
          '<div class="actions"><a class="btn btn-ghost" href="#/hierarchy">' + icon('i-grid') + 'Hierarchy</a></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Accounts</h2>' +
          '<div class="sub">' + ACCOUNTS.length + (ACCOUNTS.length === 1 ? ' account' : ' accounts') + '</div></div>' +
          '<div class="right">' + (ACCOUNTS.some(function (a) { return a.fromDb; })
            ? '<span class="chip ok">Saved in the database</span>'
            : '<span class="chip pending">Not stored in the database</span>') + '</div></div>' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Person in the register</th><th class="num">Privileges</th><th></th></tr></thead><tbody>' +
          rows + '</tbody></table></div></section>' + matrix + createForm,
      actions: ''
    };
  }

  function viewAccount(id) {
    var session = AUTH.session();
    var canManage = canManageAccounts(session);
    var a = ACCOUNTS.filter(function (x) { return x.id === id; })[0];
    if (!a) {
      return { title: 'Account', html: '<div class="page-head"><div><h1>Account</h1></div></div>' +
        '<section class="card"><div class="card-body"><p>No account with that reference.</p>' +
        '<p><a class="btn" href="#/users">Back to the accounts</a></p></div></section>', actions: '' };
    }
    return {
      title: a.name + ' · account',
      html: '<div class="page-head"><div><p class="eyebrow">Users &amp; accounts</p><h1>' + esc(a.name) + '</h1>' +
          '<p class="lede">Username <span class="mono">' + esc(a.username) + '</span> · ' + esc(ROLE_LABEL[a.role] || a.role) + '. ' +
          'Privileges belong to this account alone' + (canManage ? '.' : ', and only the Security Manager can change them.') + '</p></div></div>' +
        '<div class="actions k-topact"><a class="btn btn-ghost" href="#/users">Back to the accounts</a>' +
          (canManage ? '' : '<span class="chip">Read only</span>') + '</div>' +
        '<section class="card"><div class="card-head"><div><h2>Privileges</h2>' +
          '<div class="sub">' + a.privileges.length + ' of ' + PRIVILEGES.length + ' allowed</div></div></div>' +
          '<div class="card-body"><div class="priv-wrap">' + privilegeList(a.privileges, !canManage) + '</div>' +
          '<div class="u-err" id="u-err" role="alert"></div>' +
          '<div class="k-actions"><button class="btn btn-accent" data-action="account-save" data-id="' + esc(a.id) + '"' +
            (canManage ? '' : ' disabled') + '>Save privileges</button>' +
            '<span class="small muted" hidden>Saved in this session only.</span></div></div></section>',
      actions: ''
    };
  }

  /* ------------------------------------------------------------- risks */

  /* Priority is always computed: score = likelihood x impact, then banded. */
  var RISK_BANDS = [
    { id: 'low',      name: 'Low',      min: 1,  max: 4,  colour: '#15803d',
      action: 'Accept and review annually.' },
    { id: 'medium',   name: 'Medium',   min: 5,  max: 9,  colour: '#ca8a04',
      action: 'Monitor and review quarterly.' },
    { id: 'high',     name: 'High',     min: 10, max: 14, colour: '#ea580c',
      action: 'Action required, with an owner and a target date.' },
    { id: 'critical', name: 'Critical', min: 15, max: 25, colour: '#b91c1c',
      action: 'Immediate action, escalate to the Security Manager, review weekly.' }
  ];

  var LIKELIHOOD = [
    { v: 1, name: 'Rare',           desc: 'Not expected in the next 12 months.' },
    { v: 2, name: 'Unlikely',       desc: 'Could happen once in one to three years.' },
    { v: 3, name: 'Possible',       desc: 'Could happen about once a year.' },
    { v: 4, name: 'Likely',         desc: 'Could happen several times a year.' },
    { v: 5, name: 'Almost certain', desc: 'Happens monthly or more often.' }
  ];

  var IMPACT = [
    { v: 1, name: 'Negligible', desc: 'Minor inconvenience, no injury, loss under EGP 10,000.' },
    { v: 2, name: 'Minor',      desc: 'Small loss or a first-aid injury, EGP 10,000 to 50,000.' },
    { v: 3, name: 'Moderate',   desc: 'Lost operating time or an injury needing treatment, EGP 50,000 to 250,000.' },
    { v: 4, name: 'Major',      desc: 'Serious injury, site closure or loss of EGP 250,000 to 1,000,000.' },
    { v: 5, name: 'Severe',     desc: 'Fatality, loss over EGP 1,000,000, or risk to the operating licence.' }
  ];

  var RISK_CATEGORIES = ['Security', 'Safety', 'Fire', 'Access', 'Theft', 'Sabotage', 'Other'];

  /* One list of places, maintained on the Locations screen and used by every
     form that records a place. Retired locations stay on old records but drop
     out of the dropdowns. */
  var LOCATIONS_EXAMPLE = [
    { id: 'loc-store',     name: 'Store room',  active: true },
    { id: 'loc-yard',      name: 'North yard',  active: true },
    { id: 'loc-bay',       name: 'Loading bay', active: true },
    { id: 'loc-gate',      name: 'Gate house',  active: true },
    { id: 'loc-counter',   name: 'Front counter', active: true },
    { id: 'loc-site',      name: 'Whole site',  active: true },
    { id: 'loc-office',    name: 'Office block', active: true },
    { id: 'loc-nsky',      name: 'National Sky', active: true },
    { id: 'loc-old-yard',  name: 'Old south yard', active: false }
  ];

  var locationsState = null;

  function locations() {
    if (dbUnreadable()) return [];
    /* The list lives in the database once it has sites in it. */
    if (DB.locs && DB.locs.length) {
      return DB.locs.map(function (r) {
        return { id: r.id, name: r.name, active: !(r.data && r.data.active === false) };
      });
    }
    if (!locationsState) {
      var real = Store.listLocations();
      locationsState = (real && real.length) ? real.slice() : LOCATIONS_EXAMPLE.slice();
    }
    return locationsState;
  }

  function activeLocations() {
    return locations().filter(function (l) { return l.active; });
  }

  function locationName(idOrName) {
    var hit = locations().filter(function (l) { return l.id === idOrName || l.name === idOrName; })[0];
    return hit ? hit.name : (idOrName || '—');
  }

  var RISK_EXAMPLES = [
    { ref: 'RSK-2026-0001', title: 'Store room left unlocked overnight', category: 'Theft',
      description: 'The store room door is found unlocked on morning rounds two or three times a month, with tools and consumables inside.',
      location: 'Store room', owner: 'Facilities supervisor',
      raised: '2026-02-10', review: '2026-12-10', status: 'Open',
      likelihood: 4, impact: 4, existing_controls: 'Locked door with a key holder list; nightly patrol passes the door.',
      mitigations: 'Self-closing lock fitted; key holder list cut to three people; nightly lock check logged.',
      action_owner: 'Deputy Security Manager 1', target: '2026-11-30', incident: 'THF-2026-0001', example: true },
    { ref: 'RSK-2026-0002', title: 'Perimeter fence cut at the north yard', category: 'Access',
      description: 'Two cuts in the north yard fence were found during a patrol; the yard holds fuel and plant.',
      location: 'North yard', owner: 'Zone manager',
      raised: '2026-03-02', review: '2026-11-02', status: 'Open',
      likelihood: 4, impact: 5, existing_controls: 'Hourly patrol along the fence line.',
      mitigations: 'Temporary weld repair; fence line added to the hourly patrol; quote requested for full replacement.',
      action_owner: 'Deputy Security Manager 2', target: '2026-12-20', incident: 'SAB-2026-0003', example: true },
    { ref: 'RSK-2026-0003', title: 'Smoke detector overdue for service', category: 'Fire',
      description: 'Two detectors in the loading bay are past their service date, so a fire there could go unnoticed out of hours.',
      location: 'Loading bay', owner: 'Fire safety officer',
      raised: '2026-01-18', review: '2026-10-18', status: 'Open',
      likelihood: 3, impact: 5, existing_controls: 'Monthly alarm test; extinguishers serviced.',
      mitigations: 'Service booked; temporary heat detector installed; bay closed to vehicles overnight.',
      action_owner: 'Deputy Security Manager 3', target: '2026-12-15', incident: '', example: true },
    { ref: 'RSK-2026-0004', title: 'Delivery drivers sign in unsupervised', category: 'Security',
      description: 'Drivers reach the warehouse without an escort because the gate house is unmanned at shift change.',
      location: 'Gate house', owner: 'Logistics manager',
      raised: '2026-04-06', review: '2027-04-06', status: 'Under review',
      likelihood: 3, impact: 3, existing_controls: 'Paper sign-in book at the gate.',
      mitigations: 'Sign-in book moved inside; gate house covered during shift change.',
      action_owner: 'Deputy Security Manager 1', target: '2027-02-01', incident: '', example: true },
    { ref: 'RSK-2026-0005', title: 'Cash counted at the open counter', category: 'Theft',
      description: 'End-of-day cash is counted at the front counter in view of the entrance.',
      location: 'Front counter', owner: 'Retail manager',
      raised: '2026-05-12', review: '2026-08-12', status: 'Resolved',
      likelihood: 2, impact: 2, existing_controls: 'Two staff present at cash-up.',
      mitigations: 'Counting moved to the back office with the door closed.',
      action_owner: 'Deputy Security Manager 2', target: '2026-06-30', incident: '',
      resolution_date: '2026-07-02', resolved_by: 'Security Manager', example: true },
    { ref: 'RSK-2026-0006', title: 'No lone-working rule for night patrols', category: 'Safety',
      description: 'Night patrols are sometimes run by one officer across the whole site, with no check-in.',
      location: 'Whole site', owner: 'Security Manager',
      raised: '2026-06-01', review: '2026-12-01', status: 'Open',
      likelihood: 2, impact: 3, existing_controls: 'Radio on the officer, base manned overnight.',
      mitigations: 'Check-in call every hour; patrol pairs on the outer route.',
      action_owner: 'Security Manager', target: '2027-01-15', incident: '', example: true }
  ];

  /* Which heat-map cell is selected, if any. */
  var riskCell = null;

  function riskScore(r) { return Number(r.likelihood) * Number(r.impact); }

  function riskBand(score) {
    for (var i = 0; i < RISK_BANDS.length; i++) {
      if (score >= RISK_BANDS[i].min && score <= RISK_BANDS[i].max) return RISK_BANDS[i];
    }
    return RISK_BANDS[0];
  }

  function bandPill(score) {
    var b = riskBand(score);
    return '<span class="band-pill" style="background:' + b.colour + '">' + b.name + '</span>';
  }

  function riskSet() {
    if (dbUnreadable()) return { rows: [], example: false };
    /* The register lives in the database once it has risks in it. */
    if (DB.risks && DB.risks.length) {
      return { example: false, rows: DB.risks.map(function (r) {
        var d = r.data || {};
        return {
          ref: r.id, title: r.title, category: r.category, location: r.site,
          likelihood: r.likelihood, impact: r.impact, score: r.score,
          owner: r.owner, status: r.status || 'Open',
          raised: d.raised || null, review: d.review || null,
          description: d.description || '', existing_controls: d.existing_controls || '',
          mitigations: d.mitigations || '', action_owner: d.action_owner || '',
          target_date: d.target_date || null, incident_link: d.incident_link || ''
        };
      }) };
    }
    var real = Store.listRisks();
    if (real && real.length) return { rows: real, example: false };
    return { rows: RISK_EXAMPLES, example: true };
  }

  function levelName(list, v) {
    var hit = list.filter(function (x) { return x.v === Number(v); })[0];
    return hit ? hit.name : '—';
  }

  function viewRisks() {
    var set = riskSet();
    var resolved = set.rows.filter(function (r) { return r.status === 'Resolved'; })
      .sort(function (a, b) { return String(b.resolution_date).localeCompare(String(a.resolution_date)); });
    var rows = set.rows.filter(function (r) { return r.status !== 'Resolved'; })
      .sort(function (a, b) { return riskScore(b) - riskScore(a); });
    var counts = { low: 0, medium: 0, high: 0, critical: 0 };
    rows.forEach(function (r) { counts[riskBand(riskScore(r)).id] += 1; });
    var openHigh = rows.filter(function (r) {
      var id = riskBand(riskScore(r)).id;
      return (id === 'high' || id === 'critical') && r.status !== 'Closed';
    }).length;

    var bandCards = RISK_BANDS.map(function (b) {
      return '<div class="band-card" style="border-left-color:' + b.colour + '">' +
        '<div class="bn" style="color:' + b.colour + '">' + b.name + '</div>' +
        '<div class="bv">' + counts[b.id] + '</div>' +
        '<div class="ba">' + esc(b.action) + '</div>' +
        '<div class="br">Score ' + b.min + ' to ' + b.max + '</div>' +
      '</div>';
    }).join('');

    /* 5 x 5 heat map: impact up the side, likelihood across the top. Clicking a
       cell filters the register below to the risks in that cell. */
    var cell = riskCell;
    var mx = '<div class="matrix">' +
      '<div class="mx-corner"><span class="mx-ax">Impact</span><span class="mx-ax2">Likelihood →</span></div>' +
      [5, 4, 3, 2, 1].map(function (imp) {
        var head = '<div class="mx-lab"><strong>' + imp + '</strong> ' + esc(levelName(IMPACT, imp)) + '</div>';
        var cells = [1, 2, 3, 4, 5].map(function (lik) {
          var score = imp * lik;
          var b = riskBand(score);
          var hits = rows.filter(function (r) { return Number(r.likelihood) === lik && Number(r.impact) === imp; });
          var on = cell && cell.lik === lik && cell.imp === imp;
          return '<button type="button" class="mx-cell' + (on ? ' on' : '') + '" data-action="risk-cell" data-lik="' + lik + '" data-imp="' + imp + '" ' +
            'style="background:' + b.colour + '" ' +
            'title="Likelihood ' + lik + ' x Impact ' + imp + ' = ' + score + ' (' + b.name + ')">' +
            '<span class="c">' + (hits.length ? hits.length : '') + '</span>' +
            '<span class="s">' + score + '</span>' +
            hits.map(function (r) {
              return '<span class="rr">' + esc(r.ref.replace('RSK-', '')) + ' ' + esc(r.title.length > 22 ? r.title.slice(0, 21) + '…' : r.title) + '</span>';
            }).join('') +
          '</button>';
        }).join('');
        return head + cells;
      }).join('') +
      '<div></div>' + [1, 2, 3, 4, 5].map(function (lik) {
        return '<div class="mx-h"><strong>' + lik + '</strong> ' + esc(levelName(LIKELIHOOD, lik)) + '</div>';
      }).join('') +
    '</div>';

    var tableRows = cell
      ? rows.filter(function (r) { return Number(r.likelihood) === cell.lik && Number(r.impact) === cell.imp; })
      : rows;
    var filterNote = cell
      ? '<div class="filter-note">Showing ' + tableRows.length + (tableRows.length === 1 ? ' risk' : ' risks') +
        ' at likelihood ' + cell.lik + ' × impact ' + cell.imp + ' (score ' + (cell.lik * cell.imp) + ')' +
        ' <button type="button" class="btn btn-sm btn-ghost" data-action="risk-cell-clear">Clear</button></div>'
      : '';
    var table = '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Reference</th><th>Risk</th><th>Category</th><th>Location</th><th>Owner</th>' +
        '<th class="num">L</th><th class="num">I</th><th class="num">Score</th><th>Priority</th><th>Status</th><th class="num">Review</th>' +
      '</tr></thead><tbody>' +
      (tableRows.length ? tableRows.map(function (r) {
        var score = riskScore(r);
        return '<tr><td class="mono">' + esc(r.ref) + '</td>' +
          '<td>' + esc(r.title) + '</td>' +
          '<td>' + esc(r.category) + '</td>' +
          '<td class="muted">' + esc(r.location) + '</td>' +
          '<td class="muted">' + esc(r.owner) + '</td>' +
          '<td class="num">' + r.likelihood + '</td>' +
          '<td class="num">' + r.impact + '</td>' +
          '<td class="num"><strong>' + score + '</strong></td>' +
          '<td>' + bandPill(score) + '</td>' +
          '<td>' + esc(r.status) + '</td>' +
          '<td class="num muted">' + esc(r.review) + '</td></tr>';
      }).join('') : '<tr><td colspan="11" class="muted">No risk sits in this cell.</td></tr>') + '</tbody></table></div>';

    var records = rows.map(function (r) {
      var score = riskScore(r), b = riskBand(score);
      return '<article class="risk-card" style="border-left:4px solid ' + b.colour + '">' +
        '<div class="rc-head"><div><div class="rc-ref mono">' + esc(r.ref) + '</div>' +
          '<h3>' + esc(r.title) + '</h3></div>' +
          '<div class="rc-score"><div class="n">' + score + '</div>' +
          '<div class="b">' + bandPill(score) + '</div></div></div>' +
        '<p class="rc-desc">' + esc(r.description) + '</p>' +
        '<div class="risk-meta">' +
          '<div><div class="l">Category</div><div class="v">' + esc(r.category) + '</div></div>' +
          '<div><div class="l">Location</div><div class="v">' + esc(r.location) + '</div></div>' +
          '<div><div class="l">Risk owner</div><div class="v">' + esc(r.owner) + '</div></div>' +
          '<div><div class="l">Action owner</div><div class="v">' + esc(r.action_owner) + '</div></div>' +
          '<div><div class="l">Date raised</div><div class="v">' + esc(r.raised) + '</div></div>' +
          '<div><div class="l">Review date</div><div class="v">' + esc(r.review) + '</div></div>' +
          '<div><div class="l">Status</div><div class="v">' + esc(r.status) + '</div></div>' +
          '<div><div class="l">From incident</div><div class="v">' + (r.incident
            ? '<a href="#/reports/individual">' + esc(r.incident) + '</a>' : '—') + '</div></div>' +
        '</div>' +
        '<div class="risk-scales">' +
          '<div><div class="l">Likelihood ' + r.likelihood + '</div><div class="v">' +
            esc(levelName(LIKELIHOOD, r.likelihood)) + ': ' +
            esc((LIKELIHOOD.filter(function (x) { return x.v === Number(r.likelihood); })[0] || {}).desc || '') + '</div></div>' +
          '<div><div class="l">Impact ' + r.impact + '</div><div class="v">' +
            esc(levelName(IMPACT, r.impact)) + ': ' +
            esc((IMPACT.filter(function (x) { return x.v === Number(r.impact); })[0] || {}).desc || '') + '</div></div>' +
        '</div>' +
        '<div class="rc-mit"><div class="l">Mitigations</div><p>' + esc(r.mitigations) + '</p></div>' +
        '<div class="rc-act" style="background:' + b.colour + '14;border-color:' + b.colour + '33">' +
          '<strong style="color:' + b.colour + '">' + b.name + ' · standard action</strong> ' + esc(b.action) +
        '</div>' +
      '</article>';
    }).join('');

    var scales = '<div class="scales">' +
      '<div class="scale-col"><h4>Likelihood</h4>' + LIKELIHOOD.map(function (l) {
        return '<div class="scale-row"><span class="sv">' + l.v + '</span><span class="sn">' + esc(l.name) + '</span>' +
          '<span class="sd">' + esc(l.desc) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="scale-col"><h4>Impact</h4>' + IMPACT.map(function (l) {
        return '<div class="scale-row"><span class="sv">' + l.v + '</span><span class="sn">' + esc(l.name) + '</span>' +
          '<span class="sd">' + esc(l.desc) + '</span></div>';
      }).join('') + '</div>' +
    '</div>';

    return {
      title: 'Risk Assessment',
      html: '<div class="page-head"><div>' +
          '<p class="eyebrow">Risk</p><h1>Risk Assessment</h1>' +
          '<p class="lede" hidden>A register of risks with their likelihood and impact. The priority is calculated from the two scores, never typed.</p>' +
        '</div><div class="actions">' +
          (set.example ? '<span class="chip">Example register</span>' : '<span class="chip ok">Live register</span>') +
          '<a class="btn btn-accent" href="#/risk/new">' + icon('i-alert') + 'New risk</a>' +
          '<a class="btn btn-ghost" href="#/dashboard">' + icon('i-chart') + 'Dashboard</a></div></div>' +

        '<section class="card heatmap-card"><div class="card-head"><div><h2>Risk heat map</h2>' +
          '<div class="sub" hidden>Every risk on one grid. Click a cell to filter the register; print it on its own for a report.</div></div>' +
          '<div class="right"><span class="chip">' + openHigh + ' High or Critical still open</span>' +
          '<button class="btn btn-sm" data-action="print-heatmap">' + icon('i-print') + 'Print heat map</button></div></div>' +
          '<div class="card-body">' + mx +
          '<div class="mx-key">' + RISK_BANDS.map(function (b) {
            return '<span class="k"><span class="sw" style="background:' + b.colour + '"></span>' + b.name +
              ' (' + b.min + '–' + b.max + ')</span>';
          }).join('') + '</div>' +
          '</div></section>' +

        '<div class="risk-bands">' + bandCards + '</div>' +

        '<section class="card"><div class="card-head"><div><h2>Current risks</h2>' +
          '<div class="sub">' + rows.length + ' unresolved, highest score first</div></div>' +
          '<div class="right"><a class="btn btn-sm" href="#/risk/dashboard">Risk dashboard</a></div></div>' +
          filterNote + table + '</section>' +

        '<section class="card"><div class="card-head"><div><h2>Resolved risks</h2>' +
          '<div class="sub">' + resolved.length + ' resolved · kept readable with the date and who closed them</div></div></div>' +
          (resolved.length
            ? '<div class="table-wrap"><table class="data"><thead><tr>' +
                '<th>Reference</th><th>Risk</th><th>Priority</th><th>Category</th><th>Location</th>' +
                '<th class="num">Resolved on</th><th>Closed by</th></tr></thead><tbody>' +
                resolved.map(function (r) {
                  var score = riskScore(r);
                  return '<tr><td class="mono">' + esc(r.ref) + '</td><td>' + esc(r.title) + '</td>' +
                    '<td>' + bandPill(score) + '</td><td>' + esc(r.category) + '</td>' +
                    '<td class="muted">' + esc(r.location) + '</td>' +
                    '<td class="num">' + esc(r.resolution_date || '—') + '</td>' +
                    '<td class="muted">' + esc(r.resolved_by || '—') + '</td></tr>';
                }).join('') + '</tbody></table></div>'
            : '<div class="card-body"><p class="muted small" hidden>No risk has been resolved yet.</p></div>') +
        '</section>' +

        '<section class="card"><div class="card-head"><div><h2>Risk records</h2>' +
          '<div class="sub" hidden>Each record carries its mitigations, its action owner and the incident it came from</div></div></div>' +
          '<div class="card-body">' + records + '</div></section>' +

        '<section class="card"><div class="card-head"><div><h2>Scoring scales</h2>' +
          '<div class="sub" hidden>Plain language, so two people score the same thing the same way</div></div></div>' +
          '<div class="card-body">' + scales + '</div></section>',
      actions: ''
    };
  }

  /* ------------------------------------------------------- new risk form */

  var RISK_FORM = [
    { id: 'identity', title: 'Risk', fields: [
      { id: 'risk_ref', label: 'Risk reference', type: 'auto', hint: 'Generated when the risk is saved' },
      { id: 'risk_title', label: 'Risk title', type: 'text', required: true, wide: true,
        hint: 'One line naming the risk, for example “Store room left unlocked overnight”' },
      { id: 'category', label: 'Category', type: 'select', required: true, options: RISK_CATEGORIES },
      { id: 'location', label: 'Zone', type: 'location', required: true,
        hint: 'The building or property' },
      { id: 'owner', label: 'Risk owner', type: 'text', required: true,
        hint: 'The person accountable for the risk being managed' },
      { id: 'raised', label: 'Date raised', type: 'date', required: true },
      { id: 'review', label: 'Review date', type: 'date', required: true },
      { id: 'description', label: 'Description', type: 'textarea', rows: 4, required: true, wide: true,
        hint: 'What the risk is, and what could happen because of it' }
    ] },
    { id: 'scoring', title: 'Scoring', fields: [
      { id: 'likelihood', label: 'Likelihood (1 to 5)', type: 'select', required: true,
        options: LIKELIHOOD.map(function (l) { return l.v + ' · ' + l.name + ': ' + l.desc; }) },
      { id: 'impact', label: 'Impact (1 to 5)', type: 'select', required: true,
        options: IMPACT.map(function (l) { return l.v + ' · ' + l.name + ': ' + l.desc; }) }
    ] },
    { id: 'treatment', title: 'Treatment', fields: [
      { id: 'existing_controls', label: 'Existing controls', type: 'textarea', rows: 3, wide: true,
        hint: 'What is already in place to reduce this risk' },
      { id: 'mitigations', label: 'Mitigations', type: 'textarea', rows: 3, required: true, wide: true,
        hint: 'What will be done about it' },
      { id: 'action_owner', label: 'Action owner', type: 'text', required: true,
        hint: 'The person who carries the action' },
      { id: 'target_date', label: 'Target date', type: 'date',
        hint: 'Required for High and Critical risks' },
      { id: 'incident_link', label: 'Related incident', type: 'text', wide: true,
        hint: 'Incident code, if this risk came from one. Leave empty if not.' }
    ] }
  ];

  FORM_SCHEMA.risk = RISK_FORM;

  function priorityPanel() {
    var lik = Number(String(fieldValue('likelihood')).split(' ')[0]) || 0;
    var imp = Number(String(fieldValue('impact')).split(' ')[0]) || 0;
    if (!lik || !imp) {
      return '<div class="prio prio-empty"><div class="p-l">Priority</div>' +
        '<div class="p-v">Choose likelihood and impact</div>' +
        '<div class="p-a">The score is calculated from the two, never typed.</div></div>';
    }
    var score = lik * imp, b = riskBand(score);
    return '<div class="prio" style="border-left-color:' + b.colour + '">' +
      '<div class="p-l">Priority, calculated</div>' +
      '<div class="p-v"><strong style="color:' + b.colour + '">' + b.name + '</strong>' +
      ' <span class="p-score">' + lik + ' × ' + imp + ' = ' + score + '</span></div>' +
      '<div class="p-a"><strong>' + b.name + ':</strong> ' + esc(b.action) + '</div>' +
      '<div class="p-r">Band ' + b.name + ' covers scores ' + b.min + ' to ' + b.max + '.</div>' +
    '</div>';
  }

  function updatePriorityPanel() {
    var host = document.getElementById('risk-priority');
    if (host) host.innerHTML = priorityPanel();
  }

  function viewRiskForm() {
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Risk</p><h1>New risk</h1>' +
        '<p class="lede" hidden>Record a risk, score it, and see its priority before anything is saved.</p>' +
      '</div><div class="actions">' +
        '<button class="btn" data-action="blank-pdf" data-type="risk">' + icon('i-print') + 'Blank form (PDF)</button>' +
        '<a class="btn btn-ghost" href="#/risk">' + icon('i-back') + 'Risk Assessment</a></div></div>';

    return {
      title: 'New risk',
      html: head +
        '<div class="notice info">' + icon('i-alert') +
          '<div><strong>Priority is calculated as you score</strong>' +
          '<p>Score is likelihood times impact, banded Low 1 to 4, Medium 5 to 9, High 10 to 14, Critical 15 to 25. ' +
          'Saving writes the risk to the database, so it appears in the register and both risk reports.</p></div></div>' +
        '<div class="form-body" data-form="risk">' + renderForm({ code: 'RSK' }, RISK_FORM) + '</div>' +
        '<section class="card" id="risk-priority-card"><div class="card-head"><div><h2>Result</h2>' +
          '<div class="sub" hidden>Shown before saving, so the score is never a surprise</div></div></div>' +
          '<div class="card-body"><div id="risk-priority">' + priorityPanel() + '</div></div></section>' +
        '<div class="form-actions">' +
          (CONFIG.db.writesEnabled
            ? '<button class="btn btn-accent" data-action="risk-save">' + icon('i-report') + 'Save risk</button>'
            : '<button class="btn btn-accent" disabled aria-disabled="true" title="Saving is switched off">' + icon('i-report') + 'Save risk</button>') +
          '<button class="btn" data-action="validate">Review fields</button>' +
          '<button class="btn" data-action="blank-pdf" data-type="risk">' + icon('i-print') + 'Blank form (PDF)</button>' +
          '<a class="btn btn-ghost" href="#/risk">Cancel</a>' +
          '<span class="form-count" id="form-count"></span>' +
        '</div>',
      actions: '',
      after: function () { syncConditions(); validateAll(false); updateCounters(); updatePriorityPanel(); }
    };
  }

  /* --------------------------------------------------- risk dashboard */

  function riskHeatMap(rows) {
    return '<div class="matrix">' +
      '<div class="mx-corner"><span class="mx-ax">Impact</span><span class="mx-ax2">Likelihood →</span></div>' +
      [5, 4, 3, 2, 1].map(function (imp) {
        var head = '<div class="mx-lab"><strong>' + imp + '</strong> ' + esc(levelName(IMPACT, imp)) + '</div>';
        var cells = [1, 2, 3, 4, 5].map(function (lik) {
          var score = imp * lik, b = riskBand(score);
          var hits = rows.filter(function (r) { return Number(r.likelihood) === lik && Number(r.impact) === imp; });
          var on = riskCell && riskCell.lik === lik && riskCell.imp === imp;
          return '<button type="button" class="mx-cell' + (on ? ' on' : '') + '" data-action="risk-cell" data-lik="' + lik + '" data-imp="' + imp + '" ' +
            'style="background:' + b.colour + '" title="Likelihood ' + lik + ' × impact ' + imp + ' = ' + score + ' · ' + b.name + '">' +
            '<span class="c">' + (hits.length ? hits.length : '') + '</span><span class="s">' + score + '</span>' +
            hits.map(function (r) { return '<span class="rr">' + esc(r.ref.replace('RSK-', '')) + '</span>'; }).join('') +
          '</button>';
        }).join('');
        return head + cells;
      }).join('') +
      '<div></div>' + [1, 2, 3, 4, 5].map(function (lik) {
        return '<div class="mx-h"><strong>' + lik + '</strong> ' + esc(levelName(LIKELIHOOD, lik)) + '</div>';
      }).join('') +
    '</div>';
  }

  /* The risk register as one document: every risk, the heat map, the counts.
     Prints on its own and is the source of the PDF and Word versions. */
  var REPORT_CSS = '.k-report{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:22px 26px;box-shadow:0 1px 3px rgba(15,26,43,.06);color:#0f1a2b}'
    + '.k-sheet-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f1a2b;padding-bottom:10px;margin-bottom:6px}'
    + '.k-sheet-brand{display:flex;gap:10px;align-items:center}'
    + '.k-sheet-mark{width:28px;height:28px;border-radius:7px;background:#0b1220;color:#fff;display:flex;align-items:center;justify-content:center;flex:none}'
    + '.k-org{font-size:15px;font-weight:700}.k-sub2{font-size:10px;color:#65758c}'
    + '.k-sub3{font-size:9.5px;letter-spacing:.09em;text-transform:uppercase;color:#65758c;margin-top:2px}'
    + '.k-ref{text-align:right;font-size:10px;color:#65758c;flex:none}'
    + '.k-refbox{border:1px solid #94a3b8;border-radius:3px;padding:3px 8px;margin-top:4px;font-family:ui-monospace,monospace;color:#0f1a2b}'
    + '.k-counts{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.k-counts-report{margin:8px 0 14px}'
    + '.k-count{border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:2px}'
    + '.k-num{font-size:22px;font-weight:650;font-variant-numeric:tabular-nums}'
    + '.k-lbl{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}'
    + '.k-report h4{font-size:11px;margin:16px 0 6px;padding:4px 8px;background:#eef2f7;border-left:3px solid #0f1a2b;letter-spacing:.03em}'
    + '.k-report .data{font-size:12px}.k-report-block{margin:0 0 14px;border:0;box-shadow:none}'
    + '.k-filters{font-size:11px;color:#65758c;margin:8px 0 14px}'
    + '.k-sheet-foot{margin-top:18px;border-top:1px solid #cbd5e1;padding-top:6px;display:flex;justify-content:space-between;font-size:9px;color:#8b99ab}'
    + '.risk-heat .heat-cell{padding:6px 8px}.heat-score{font-size:10px;color:#94a3b8}.heat-n{font-weight:700}'
    + '@media print{.k-report{border:0;box-shadow:none;padding:0}.k-topact,.no-print{display:none!important}}';

  function ensureReportCss() {
    if (document.getElementById('smao-report-css')) return;
    var st = document.createElement('style');
    st.id = 'smao-report-css';
    st.textContent = REPORT_CSS;
    document.head.appendChild(st);
  }

  function viewRiskReport() {
    ensureReportCss();
    var set = riskSet();
    var rows = set.rows.slice().sort(function (x, y) { return riskScore(y) - riskScore(x); });
    var counts = { low: 0, medium: 0, high: 0, critical: 0 };
    rows.forEach(function (r) { counts[riskBand(riskScore(r)).id] += 1; });
    var open = rows.filter(function (r) { return r.status !== 'Resolved'; }).length;

    /* heat map counts: how many risks sit on each likelihood × impact cell */
    var grid = {};
    rows.forEach(function (r) {
      var k = r.likelihood + 'x' + r.impact;
      grid[k] = (grid[k] || 0) + 1;
    });
    var heat = '<table class="data risk-heat"><thead><tr><th>Impact ↓ / Likelihood →</th>' +
      [1, 2, 3, 4, 5].map(function (l) { return '<th class="num">' + l + '</th>'; }).join('') + '</tr></thead><tbody>';
    for (var imp = 5; imp >= 1; imp--) {
      heat += '<tr><th scope="row">' + imp + '</th>';
      for (var lik = 1; lik <= 5; lik++) {
        var score = lik * imp, band = riskBand(score), n = grid[lik + 'x' + imp] || 0;
        heat += '<td class="num heat-cell" style="background:' + band.colour + '14;border-left:3px solid ' + band.colour + '">' +
          '<span class="heat-score">' + score + '</span>' + (n ? ' <span class="heat-n">' + n + '</span>' : '') + '</td>';
      }
      heat += '</tr>';
    }
    heat += '</tbody></table>';

    var table = '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>Ref</th><th>Risk</th><th>Category</th><th>Zone</th><th>Owner</th>' +
      '<th class="num">L</th><th class="num">I</th><th class="num">Score</th><th>Priority</th><th>Status</th><th>Review</th>' +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        var b = riskBand(riskScore(r));
        return '<tr><td class="mono">' + esc(r.ref) + '</td><td>' + esc(r.title) + '</td>' +
          '<td class="muted">' + esc(r.category || '—') + '</td><td class="muted">' + esc(r.location || '—') + '</td>' +
          '<td class="muted">' + esc(r.owner || '—') + '</td>' +
          '<td class="num">' + r.likelihood + '</td><td class="num">' + r.impact + '</td>' +
          '<td class="num"><strong>' + riskScore(r) + '</strong></td>' +
          '<td><span class="chip" style="border-left:3px solid ' + b.colour + '">' + b.name + '</span></td>' +
          '<td>' + esc(r.status || '—') + '</td><td class="muted">' + esc(r.review || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    var bandCards = RISK_BANDS.map(function (b) {
      return '<div class="k-count" style="border-left:3px solid ' + b.colour + '">' +
        '<span class="k-num">' + counts[b.id] + '</span><span class="k-lbl">' + b.name + ' · score ' + b.min + '–' + b.max + '</span></div>';
    }).join('');

    return {
      title: 'Risk report',
      html: '<div class="page-head"><div><p class="eyebrow">Reports</p><h1>Risk report</h1>' +
          '<p class="lede">The risk register as one document: every risk with its likelihood, impact, score and priority, ' +
          'the heat map it sits on, and the counts behind it. Print it, or save it as a PDF from the print dialog.</p></div></div>' +
        '<div class="actions k-topact no-print"><button class="btn btn-accent" data-action="print">' + icon('i-print') + 'Print or save as PDF</button>' +
          '<a class="btn btn-ghost" href="#/risk">Back to the register</a>' +
          (set.example ? '<span class="chip pending">Example risks</span>' : '<span class="chip ok">Live register</span>') + '</div>' +
        '<div class="k-report" id="k-sheet">' +
          '<div class="k-sheet-head"><div class="k-sheet-brand">' +
            '<span class="k-sheet-mark"><svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true">' +
              '<path d="M32 8l18 6.6v15.2C50 41 42.4 50.6 32 54.4 21.6 50.6 14 41 14 29.8V14.6z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>' +
              '<circle cx="32" cy="29" r="4.6" fill="#1d4ed8"/><path d="M32 33.6v9" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></span>' +
            '<div><div class="k-org">HRE Solutions</div><div class="k-sub2">Security and Risk Management System</div>' +
            '<div class="k-sub3">Reports · risk report</div></div></div>' +
            '<div class="k-ref">Risks<div class="k-refbox">' + rows.length + '</div></div>' +
          '</div>' +
          '<div class="k-counts k-counts-report">' +
            '<div class="k-count"><span class="k-num">' + rows.length + '</span><span class="k-lbl">Risks</span></div>' +
            '<div class="k-count"><span class="k-num">' + open + '</span><span class="k-lbl">Open</span></div>' +
            bandCards +
          '</div>' +
          '<h4>The heat map</h4>' + heat +
          '<p class="k-filters">Each cell shows the score for that pair (likelihood × impact), and the bold number is how many risks sit there.</p>' +
          '<h4>Every risk</h4>' + table +
          '<section class="card k-report-block"><div class="card-head"><div><h2>How the score is reached</h2></div></div>' +
            '<div class="card-body"><p>Score = likelihood × impact, each on a 1 to 5 scale. ' +
            'The score picks the band: 1–4 Low, 5–9 Medium, 10–14 High, 15–25 Critical. ' +
            'For example ' + (rows[0] ? esc(rows[0].ref) + ' is ' + rows[0].likelihood + ' × ' + rows[0].impact + ' = ' + riskScore(rows[0]) + ', ' + riskBand(riskScore(rows[0])).name + '.' : 'no risks are recorded yet.') + '</p>' +
            '<p>Nothing in this report is typed: change a risk and the score, the band, the heat map and the counts all move with it.</p></div></section>' +
          '<div class="k-sheet-foot"><span>HRE Solutions · Security and Risk Management System</span>' +
            '<span>All rights reserved to HRE Solutions · Hany Elframawy</span></div>' +
        '</div>',
      actions: ''
    };
  }

  function viewRiskDashboard() {
    var set = riskSet();
    var all = set.rows;
    var current = all.filter(function (r) { return r.status !== 'Resolved'; });
    var today = CLOCK().today();

    var byBand = { low: 0, medium: 0, high: 0, critical: 0 };
    current.forEach(function (r) { byBand[riskBand(riskScore(r)).id] += 1; });

    function tally(list, key) {
      var out = {};
      list.forEach(function (r) { var k = r[key] || '—'; out[k] = (out[k] || 0) + 1; });
      return out;
    }

    function bars(obj, colour) {
      var keys = Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; });
      var max = Math.max.apply(null, keys.map(function (k) { return obj[k]; }).concat([1]));
      return keys.map(function (k) {
        return '<div class="hbar"><div class="hb-top"><span>' + esc(k) + '</span><span class="val">' + obj[k] + '</span></div>' +
          '<div class="track"><span style="width:' + Math.round(obj[k] / max * 100) + '%;background:' + colour + '"></span></div></div>';
      }).join('');
    }

    var bandTiles = RISK_BANDS.map(function (b) {
      return '<div class="rb-item" style="border-top:3px solid ' + b.colour + '">' +
        '<div class="rb-n">' + byBand[b.id] + '</div>' +
        '<div class="rb-l" style="color:' + b.colour + '">' + b.name + '</div></div>';
    }).join('');

    var overdueReviews = current.filter(function (r) { return r.review && r.review < today; });
    var overdueActions = current.filter(function (r) { return r.target && r.target < today; });

    function overdueTable(list, dateField, label) {
      if (!list.length) return '<p class="muted small">Nothing overdue.</p>';
      return '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Risk</th><th>Priority</th><th>Owner</th>' +
        '<th class="num">' + label + '</th></tr></thead><tbody>' +
        list.map(function (r) {
          return '<tr><td class="mono">' + esc(r.ref) + '</td><td>' + esc(r.title) + '</td>' +
            '<td>' + bandPill(riskScore(r)) + '</td><td class="muted">' + esc(r.action_owner || r.owner) + '</td>' +
            '<td class="num">' + esc(r[dateField]) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    /* Trends: risks raised per month over the last 12 months. */
    var cnow = CLOCK().parts(new Date()), months = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(Date.UTC(cnow.y, cnow.m - 1 - i, 1));
      months.push({ key: d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'),
        label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), count: 0 });
    }
    all.forEach(function (r) {
      var m = months.filter(function (x) { return x.key === String(r.raised).slice(0, 7); })[0];
      if (m) m.count += 1;
    });
    var maxMonth = Math.max(1, Math.max.apply(null, months.map(function (m) { return m.count; })));
    var trend = months.map(function (m) {
      return '<div class="col" title="' + esc(m.label) + ': ' + m.count + '"><div class="bar' + (m.count ? ' has' : '') +
        '" style="height:' + Math.max(3, Math.round(m.count / maxMonth * 100)) + '%"></div></div>';
    }).join('');

    return {
      title: 'Risk dashboard',
      html: '<div class="page-head"><div><p class="eyebrow">Risk</p><h1>Risk dashboard</h1>' +
          '<p class="lede" hidden>The register at a glance: bands, categories, status, places, trends, and what is overdue.</p></div>' +
          '<div class="actions"><a class="btn" href="#/risk">' + icon('i-back') + 'Risk Assessment</a>' +
          '<a class="btn btn-accent" href="#/risk/new">' + icon('i-alert') + 'New risk</a></div></div>' +

        '<div class="risk-block">' + bandTiles +
          '<div class="rb-open"><div class="rb-n">' + (byBand.high + byBand.critical) + '</div>' +
          '<div class="rb-l">High and Critical open</div></div></div>' +

        '<div class="charts">' +
          '<section class="chart-card"><h3>By category</h3><div class="hint">Current risks</div>' +
            '<div class="hbars">' + bars(tally(current, 'category'), '#1d4ed8') + '</div></section>' +
          '<section class="chart-card"><h3>By status</h3><div class="hint">All risks</div>' +
            '<div class="hbars">' + bars(tally(all, 'status'), '#0f766e') + '</div></section>' +
          '<section class="chart-card"><h3>By location</h3><div class="hint">Current risks</div>' +
            '<div class="hbars">' + bars(tally(current, 'location'), '#7c3aed') + '</div></section>' +
        '</div>' +

        '<section class="card"><div class="card-head"><div><h2>Raised over time</h2>' +
          '<div class="sub" hidden>Risks raised per month, last 12 months</div></div></div>' +
          '<div class="card-body"><div class="cols">' + trend + '</div>' +
          '<div class="col-labels">' + months.map(function (m) { return '<span>' + esc(m.label.charAt(0)) + '</span>'; }).join('') + '</div>' +
          '</div></section>' +

        '<section class="card heatmap-card"><div class="card-head"><div><h2>Heat map</h2>' +
          '<div class="sub" hidden>Current risks only; click a cell to open it in the register</div></div>' +
          '<div class="right"><button class="btn btn-sm" data-action="print-heatmap">' + icon('i-print') + 'Print heat map</button></div></div>' +
          '<div class="card-body">' + riskHeatMap(current) + '</div></section>' +

        '<div class="charts">' +
          '<section class="card"><div class="card-head"><div><h2>Overdue reviews</h2>' +
            '<div class="sub">' + overdueReviews.length + ' past their review date</div></div></div>' +
            overdueTable(overdueReviews, 'review', 'Review date') + '</section>' +
          '<section class="card"><div class="card-head"><div><h2>Overdue actions</h2>' +
            '<div class="sub">' + overdueActions.length + ' past their target date</div></div></div>' +
            overdueTable(overdueActions, 'target', 'Target date') + '</section>' +
        '</div>',
      actions: ''
    };
  }

  /* ----------------------------------------------------------- locations */

  /* Attendance lives in assets/hr.js: a proposal for the client to judge. */
  function viewHR() {
    if (window.SMAO_HR) return window.SMAO_HR.view();
    return { title: 'Attendance', html: '<section class="card"><div class="card-body"><p>The attendance sheet could not load.</p></div></section>' };
  }

  /* A person changes his own password here. The database does the change; the
     screen only carries it, so a new password never has to be sent anywhere. */
  function viewPassword() {
    var s = AUTH.session() || {};
    return {
      title: 'My password',
      html: '<div class="page-head"><div><p class="eyebrow">Account</p><h1>My password</h1>' +
          '<p class="lede">Change the password you sign in with. Eight characters or more, letters and digits, ' +
          'and never the same as the one you were given.</p></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>' + esc(s.name || 'Signed-in account') + '</h2>' +
          '<div class="sub">' + esc(s.username || '') + (s.role ? ' · ' + esc(ROLE_LABEL[s.role] || s.role) : '') + '</div></div></div>' +
        '<div class="card-body"><div class="fld"><label class="f-lbl" for="pw-new">New password</label>' +
          '<input class="inp" id="pw-new" type="password" autocomplete="new-password" spellcheck="false">' +
          '<p class="f-hint" hidden>It is saved to your account, not to this page. Nobody can read it back.</p></div>' +
        '<div class="k-actions" style="margin-top:10px"><button class="btn btn-accent" data-action="password-save">Save the new password</button>' +
        '<span class="small muted" id="pw-msg"></span></div></div></section>'
    };
  }

  /* Emergency plans live in assets/emergency.js: one plan per zone, printable,
     with its approval. This is only the door to it. */
  function viewEmergency() {
    if (window.SMAO_EMERGENCY) return window.SMAO_EMERGENCY.view();
    return { title: 'Emergency plans', html: '<section class="card"><div class="card-body">'
      + '<p>The emergency plans could not load.</p></div></section>' };
  }

  /* Policies and procedures live in assets/policy.js: a form the client fills
     himself, or fills from a Word file, with numbered steps, the reading log
     and a print. This is only the door to it. */
  function viewPolicy() {
    if (window.SMAO_POLICY) return window.SMAO_POLICY.view();
    return { title: 'Policies and procedures', html: '<section class="card"><div class="card-body">'
      + '<p>The policies section could not load.</p></div></section>' };
  }

  /* Keys Management lives in assets/keys.js: the client's own field list, and counts
     worked out from the register rather than typed. This is only the door to it. */
  /* The 60-day list lives in its own file: assets/due.js. */
  function viewDue() { return window.SMAO_DUE.view(); }

  /* People and their history live in assets/people.js. */
  /* The risk registers that sit under Risk Management; Risk Assessment itself
     keeps the long-standing risk page. */
  /* A subcategory that has a place in the navigation and no register yet: it
     says so plainly instead of opening an empty page or a dead link. */
  /* Messages and the bell live in assets/messages.js. */
  function viewMessages(params) {
    if (window.SMAO_MSG) return window.SMAO_MSG.view(location.hash || '');
    return { title: 'Messages', html: '<section class="card"><div class="card-body"><p>The messages could not load.</p></div></section>', actions: '' };
  }

  function viewSoon(params) {
    var slug = String((params && params[1]) || '').replace(/-/g, ' ');
    var label = slug.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    return {
      title: label,
      html: '<div class="page-head"><div><p class="eyebrow">In progress</p><h1>' + esc(label) + '</h1>' +
        '<p class="lede" hidden>This register is part of the workspace and its screen is being built. Nothing is recorded here yet.</p></div></div>' +
        '<section class="card"><div class="card-body"><p class="muted">The fields for ' + esc(label) +
        ' have not been agreed yet, so the register opens empty rather than with guessed fields.</p></div></section>',
      actions: ''
    };
  }

  function viewRiskReg(params) {
    if (!window.SMAO_RISKREG) return { title: 'Risk Management', html: '<section class="card"><div class="card-body"><p>The register could not load.</p></div></section>' };
    if (params && params[1] === 'assessment') return viewRisks();
    return window.SMAO_RISKREG.view(params && params[1]);
  }

  function viewPeople(params) {
    if (!window.SMAO_PEOPLE) return { title: 'People', html: '<section class="card"><div class="card-body"><p>The register could not load.</p></div></section>' };
    /* The route hands over the path with its leading slash: the id starts after it. */
    var rest = String((params && params[1]) || '').replace(/^\//, '');
    if (/\/edit$/.test(rest)) return window.SMAO_PEOPLE.viewPersonEdit(rest.replace(/\/edit$/, ''));
    return rest ? window.SMAO_PEOPLE.viewPerson(rest) : window.SMAO_PEOPLE.viewList();
  }

  /* The yearly export lives in assets/annual.js. */
  function viewExport() {
    if (window.SMAO_EXPORT) return window.SMAO_EXPORT.view();
    return { title: 'Yearly export', html: '<section class="card"><div class="card-body"><p>The export could not load.</p></div></section>' };
  }

  /* The inspection register lives in assets/inspections.js. */
  function viewInspections() {
    if (window.SMAO_INSPECTIONS) return window.SMAO_INSPECTIONS.view();
    return { title: 'Inspections', html: '<section class="card"><div class="card-body"><p>The register could not load.</p></div></section>' };
  }

  function viewKeys() {
    if (window.SMAO_KEYS) return window.SMAO_KEYS.view();
    return { title: 'Keys Management', html: '<section class="card"><div class="card-body">'
      + '<p>The key register could not load.</p></div></section>' };
  }

  /* Lean lives in assets/lean.js. */
  function viewLean() {
    if (window.SMAO_LEAN) return window.SMAO_LEAN.view((location.hash || '').replace(/^#/, ''));
    return { title: 'Lean', html: '<section class="card"><div class="card-body">' +
      '<p>The Lean section could not load.</p></div></section>' };
  }

  /* Business and assets live in assets/finance.js. */
  function viewAssets() {
    if (window.SMAO_FINANCE) return window.SMAO_FINANCE.view((location.hash || '').replace(/^#/, ''));
    return { title: 'Business and assets', html: '<section class="card"><div class="card-body">' +
      '<p>The business and assets section could not load.</p></div></section>' };
  }

  /* Audits live in assets/audits.js. */
  function viewAudits() {
    if (window.SMAO_AUDITS) return window.SMAO_AUDITS.view((location.hash || '').replace(/^#/, ''));
    return { title: 'Audits', html: '<section class="card"><div class="card-body">' +
      '<p>The audits section could not load.</p></div></section>' };
  }

  /* Supply chain lives in assets/supply.js. */
  function viewSupply() {
    if (window.SMAO_SUPPLY) return window.SMAO_SUPPLY.view((location.hash || '').replace(/^#/, ''));
    return { title: 'Supply chain', html: '<section class="card"><div class="card-body">' +
      '<p>The supply chain section could not load.</p></div></section>' };
  }

  /* Logbook and handover live in assets/logbook.js. */
  function viewLogbook() {
    if (window.SMAO_LOGBOOK) return window.SMAO_LOGBOOK.view((location.hash || '').replace(/^#/, ''));
    return { title: 'Shift logbook', html: '<section class="card"><div class="card-body"><p>The logbook could not load.</p></div></section>' };
  }
  function viewHandover() {
    if (window.SMAO_LOGBOOK) return window.SMAO_LOGBOOK.view((location.hash || '').replace(/^#/, ''));
    return { title: 'Shift handover record', html: '<section class="card"><div class="card-body"><p>The handover record could not load.</p></div></section>' };
  }

  /* One zone, on its own page: the zone, and everything attached to it in one
     place. Each row opens the record it names. A register that carries no zone
     says so here rather than pretending it belongs. */
  function viewZone(params) {
    var id = params && params[1] ? decodeURIComponent(params[1]) : '';
    return {
      title: 'Zone',
      html: '<div class="page-head"><div><p class="eyebrow">Settings · Zones</p><h1>Zone</h1></div>' +
        '<div class="actions"><a class="btn btn-ghost" href="#/locations">All zones</a></div></div>' +
        '<div id="zone-body"><p class="muted">Reading the zone…</p></div>',
      after: function () { loadZone(id); }
    };
  }

  function loadZone(id) {
    var box = document.getElementById('zone-body');
    if (!box) return;
    var sess = AUTH.session();
    var q = function (path) { return window.fetch(DB.url(path), { headers: DB.h(sess) }).then(function (r) { return r.json(); }); };
    var enc = encodeURIComponent(id);
    Promise.all([
      q('locations?id=eq.' + enc + '&select=*'),
      q('incidents?select=reference,type,status,summary,reported_at&location_id=eq.' + enc + '&order=reported_at.desc&limit=1000'),
      q('keys_register?select=id,usage,serial,layout,total,delivered&location_id=eq.' + enc + '&order=id.asc&limit=1000'),
      q('inspections?select=id,inspection_date,subject,kind,inspector&zone_id=eq.' + enc + '&order=inspection_date.desc&limit=1000'),
      q('handover_tasks?select=id,task,owner_name,responsible_day,responsible_shift,status&zone_id=eq.' + enc + '&order=created_at.desc&limit=1000')
    ]).then(function (r) {
      var zone = (r[0] || [])[0];
      if (!zone) {
        box.innerHTML = '<section class="card"><div class="card-body"><p>That zone is not on the register.</p>' +
          '<p><a class="btn btn-ghost" href="#/locations">All zones</a></p></div></section>';
        return;
      }
      var incidents = r[1] || [], keys = r[2] || [], inspections = r[3] || [], handovers = r[4] || [];
      q('permissions?select=prefix,serial,kind,holder,zone_id,issued_at&zone_id=eq.' + enc + '&order=issued_at.desc&limit=1000')
        .then(function (rows) { paintZone(zone, incidents, keys, inspections, rows || [], handovers); })
        .catch(function () { paintZone(zone, incidents, keys, inspections, [], handovers); });
    }).catch(function (e) {
      box.innerHTML = '<section class="card"><div class="card-body"><p>The zone could not be read: ' + esc(e.message) + '</p></div></section>';
    });
  }

  function paintZone(zone, incidents, keys, inspections, permits, handovers) {
    var box = document.getElementById('zone-body');
    if (!box) return;
    var card = function (title, count, note, head, rows, empty) {
      return '<section class="card" style="margin-bottom:16px"><div class="card-head"><div><h2>' + esc(title) + '</h2>' +
        '<div class="sub">' + esc(note) + '</div></div><div class="right"><span class="chip">' + count + '</span></div></div>' +
        (rows.length
          ? '<div class="table-wrap"><table class="data"><thead><tr>' + head + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'
          : '<div class="card-body"><p class="muted">' + esc(empty) + '</p></div>') + '</section>';
    };
    var incidentRows = incidents.map(function (x) {
      return '<tr><td class="mono">' + esc(x.reference) + '</td><td>' + esc(x.summary || 'Untitled incident') + '</td>' +
        '<td>' + statusChip(x.status) + '</td><td class="muted">' + esc(fmtStamp(x.reported_at)) + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/reports/individual" data-action="open-report" data-ref="' +
        esc(x.reference) + '">Open report</a></td></tr>';
    });
    var keyRows = keys.map(function (x) {
      return '<tr><td class="mono">' + esc(x.id) + '</td><td>' + esc(x.usage) + '</td><td>' + esc(x.serial) + '</td>' +
        '<td class="muted">' + esc(x.layout) + '</td><td class="num">' + (x.total || 0) + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/keys/' + encodeURIComponent(x.id) + '">Open the key</a></td></tr>';
    });
    var inspectionRows = inspections.map(function (x) {
      return '<tr><td class="mono">' + esc(fmtDate(x.inspection_date)) + '</td><td>' + esc(x.subject) + '</td>' +
        '<td>' + esc(x.kind || '—') + '</td><td>' + esc(x.inspector || '—') + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/inspections">Open the register</a></td></tr>';
    });
    var permitRows = permits.map(function (x) {
      return '<tr><td class="mono">' + esc(permCodeOf(x)) + '</td>' +
        '<td>' + esc((PERMS[x.kind] && PERMS[x.kind].short) || x.kind) + '</td>' +
        '<td>' + (x.holder ? '<a class="xref" href="#/people">' + esc(x.holder) + '</a>' : '—') + '</td>' +
        '<td class="muted">' + esc(fmtDate(x.issued_at)) + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/permissions">Open the register</a></td></tr>';
    });
    var handoverRows = handovers.filter(function (t) { return t.status !== 'closed'; }).map(function (t) {
      return '<tr><td>' + esc(t.task) + '</td><td>' + esc(t.owner_name || '—') + '</td>' +
        '<td class="mono">' + esc(t.responsible_day || '') + '</td><td>' + esc(t.responsible_shift || '') + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/handover/report">Open the handover report</a></td></tr>';
    });
    box.innerHTML =
      '<section class="card" style="margin-bottom:16px"><div class="card-head"><div><h2>' + esc(zone.name) + '</h2>' +
        '<div class="sub">' + esc(zone.address || 'No address recorded') + (zone.contact ? ' · ' + esc(zone.contact) : '') + '</div></div>' +
        '<div class="right"><span class="chip ok">Active</span></div></div>' +
      '<div class="card-body"><div class="kpis">' +
        '<div class="kpi"><div class="k-k">Incidents</div><div class="k-v">' + incidents.length + '</div></div>' +
        '<div class="kpi"><div class="k-k">Keys</div><div class="k-v">' + keys.length + '</div></div>' +
        '<div class="kpi"><div class="k-k">Inspections</div><div class="k-v">' + inspections.length + '</div></div>' +
        '<div class="kpi"><div class="k-k">Permits</div><div class="k-v">' + permits.length + '</div></div>' +
      '</div><p class="small muted" style="margin:10px 0 0" hidden>Everything below is attached to this zone by its reference, not by a typed name.</p></div></section>' +
      card('Incidents in this zone', incidents.length, 'Read from the incident register by zone reference',
        '<th>Code</th><th>Incident</th><th>Status</th><th>Reported</th><th></th>', incidentRows, 'No incident is recorded against this zone.') +
      card('Keys for this zone', keys.length, 'Read from the key register by zone reference',
        '<th>Key</th><th>Usage</th><th>Serial</th><th>Layout</th><th class="num">Total</th><th></th>', keyRows, 'No key is recorded for this zone.') +
      card('Inspections of this zone', inspections.length, 'Read from the inspection register by zone reference',
        '<th>Date</th><th>Subject</th><th>Kind</th><th>Inspector</th><th></th>', inspectionRows, 'No inspection is recorded against this zone.') +
      card('Permits for this zone', permits.length, 'Read from the permit register by zone reference',
        '<th>Serial</th><th>Kind</th><th>Holder</th><th>Issued</th><th></th>', permitRows, 'No permit names this zone.') +
      card('Shift handovers for this zone', handoverRows.length, 'Read from the handover register by zone reference',
        '<th>Task</th><th>Owner</th><th>Day</th><th>Shift</th><th></th>', handoverRows, 'No handover task is open.');
  }

  function viewLocations() {
    var list = locations();
    function usage(name) {
      var r = riskSet().rows.filter(function (x) { return x.location === name; }).length;
      var i = records().filter(function (x) { return x.site === name; }).length;
      return { risks: r, incidents: i };
    }
    var rows = list.map(function (l) {
      var u = usage(l.name);
      return '<tr><td><input class="inp inp-sm" id="loc-' + esc(l.id) + '" value="' + esc(l.name) + '" aria-label="Location name"></td>' +
        '<td>' + (l.active ? '<span class="chip ok">Active</span>' : '<span class="chip">Retired</span>') + '</td>' +
        '<td class="num muted">' + u.risks + '</td><td class="num muted">' + u.incidents + '</td>' +
        '<td class="right">' +
          '<button class="btn btn-sm" data-action="loc-rename" data-loc="' + esc(l.id) + '">Rename</button> ' +
          '<button class="btn btn-sm btn-ghost" data-action="loc-toggle" data-loc="' + esc(l.id) + '">' +
            (l.active ? 'Retire' : 'Restore') + '</button>' +
        '</td></tr>';
    }).join('');

    return {
      title: 'Locations',
      html: '<div class="page-head"><div><p class="eyebrow">Settings</p><h1>Zones</h1>' +
          '<p class="lede">These are the buildings and properties the workspace covers. Every form that records a place uses this one list, ' +
          'so the same zone is never spelled two ways. A retired zone stays on old records but leaves the dropdowns.</p></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Add a zone</h2>' +
          '<div class="sub" hidden>Only an admin can change this list</div></div>' +
          '<div class="right"><span class="chip">Not saved yet</span></div></div>' +
          '<div class="card-body"><div class="loc-add">' +
            '<input class="inp" id="loc-new" placeholder="Building or property name, for example “National Sky”" aria-label="New zone name">' +
            '<button class="btn btn-accent" data-action="loc-add">Add zone</button>' +
          '</div></div></section>' +
        '<section class="card"><div class="card-head"><div><h2>Zones</h2>' +
          '<div class="sub">' + list.filter(function (l) { return l.active; }).length + ' active · ' +
          list.filter(function (l) { return !l.active; }).length + ' retired</div></div></div>' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Status</th>' +
          '<th class="num">Risks</th><th class="num">Incidents</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</section>',
      actions: ''
    };
  }

  /* "a, b and c" — used where a section lists its own contents. */
  function listNames(items) {
    var list = items.filter(Boolean);
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  /* The four main categories. Each one is a tile on the Home screen and a group
     in the sidebar, and its subcategories are the same list in both places. */
  var MAIN_CATS = [
    { title: 'Security Operation', band: 'Operations', icon: 'i-report',
      blurb: 'The day-to-day work of the security team: incidents, permissions, the shift logbook and handover, inspections, keys and permits.',
      items: [
        ['Security incident report', '#/incidents'], ['All incidents', '#/incidents/all'],
        ['Security permissions', '#/permissions'], ['Shift logbook', '#/logbook'],
        ['Shift handover', '#/handover'], ['Inspections', '#/inspections'],
        ['Keys Management', '#/keys'], ['Permits', '#/permits']
      ] },
    { title: 'People management', band: 'People and governance', icon: 'i-grid',
      blurb: 'Everyone the project deals with: the register and each person history, the staff list, the reporting line, accounts, roster, attendance, training, compliance, leave and emergency contacts.',
      items: [
        ['People and their history', '#/people'], ['Project staff management', '#/manpower'],
        ['Hierarchy', '#/hierarchy'], ['Users & accounts', '#/users'],
        ['Daily roster', '#/roster'], ['Attendance', '#/attendance'],
        ['Training and certifications', '#/training'], ['Compliance', '#/compliance'],
        ['Leave and absence', '#/leave'], ['Emergency contacts', '#/emergency-contacts']
      ] },
    { title: 'Risk Management', band: 'Operations', icon: 'i-alert',
      blurb: 'The risk register and everything that feeds it: the actions taken, the near misses, the method statements, the substances on site, the fire risk, the insurance and the reviews.',
      items: [
        ['Risk Assessment', '#/risk'], ['Risk Actions', '#/risk/risk_action'],
        ['Near Misses', '#/risk/near_miss'], ['Method Statements', '#/risk/method_statement'],
        ['Hazardous Substances', '#/risk/hazardous_substance'],
        ['Fire Risk Assessment', '#/risk/fire_risk_assessment'],
        ['Insurance', '#/risk/insurance'], ['Risk Reviews', '#/risk/risk_review']
      ] },
    { title: 'Audits', band: 'Operations', icon: 'i-check',
      blurb: 'The audit of every section: the year and month plan, the checklists, the audits themselves, the findings and the corrective actions. The audit reads the records the site already keeps; it does not repeat the inspection.',
      items: [
        ['Audit plan', '#/audits/plan'], ['Checklists', '#/audits/checklists'],
        ['Audits', '#/audits/register'], ['Findings', '#/audits/findings'],
        ['Corrective actions', '#/audits/actions'], ['My audits', '#/audits/mine']
      ] },
    { title: 'Policy and procedures', band: 'People and governance', icon: 'i-file',
      blurb: 'The controlled documents: the policies themselves, and the procedures that name the policy they serve.',
      items: [['Policy', '#/policy'], ['Procedures', '#/policy/procedures']] },
    { title: 'Supply chain', icon: 'i-db', band: 'Resources and reporting',
      blurb: 'What the site asks HQ for and what arrives: the catalogue, the requisitions, the receipts line by line, the stock on site, the kit issued to each person, and what comes back.',
      items: [
        ['Catalogue', '#/supply/catalogue'], ['Requests', '#/supply/requests'],
        ['Receipts', '#/supply/receipts'], ['Store stock', '#/supply/stock'],
        ['Issued to staff', '#/supply/issued'], ['Returns and replacements', '#/supply/returns']
      ] },
    { title: 'Lean', band: 'Operations', icon: 'i-trend',
      blurb: 'The improvement work: the KPI board read from the system itself, the weekly 5S walk, Kaizen ideas, A3 problem solving, the waste register, Gemba walks and standard work. Nothing enters without an owner, a date and a number, and nothing closes unless the number improved.',
      items: [
        ['KPI board', '#/lean/kpi'], ['5S audits', '#/lean/5s'],
        ['Kaizen ideas', '#/lean/kaizen'], ['A3 problem solving', '#/lean/a3'],
        ['Waste register', '#/lean/waste'], ['Gemba walks', '#/lean/gemba'],
        ['Standard work', '#/lean/standard']
      ] },
    { title: 'Business and assets', icon: 'i-coins', band: 'Resources and reporting',
      blurb: 'The board case, the money it releases and the kit it buys: a business case with the options, the risk and the return; the project budget in capex and opex with planned, spent, committed and variance; and the equipment register with the movement history of every item.',
      items: [
        ['Business cases', '#/assets/cases'], ['Project budget', '#/assets/budget'],
        ['Equipment register', '#/assets/equipment']
      ] },
    { title: 'Outputs', icon: 'i-chart', band: 'Resources and reporting',
      blurb: 'The reports, arranged by the part of the work they belong to.',
      items: [
        ['All incident reports', '#/reports/all-incidents'], ['Monthly incidents', '#/reports/monthly'],
        ['General inventory report', '#/reports/inventory'], ['Statistical report', '#/reports/statistical'],
        ['Monthly turnover', '#/reports/turnover'], ['The next 60 days · expiry list', '#/due'],
        ['Individual report', '#/reports/individual'], ['Risk report', '#/reports/risk'],
        ['Yearly export', '#/export']
      ] }
  ];
  /* The categories are ordered in three bands, the same three the sidebar
     carries, so the screen and the menu never disagree. */
  var BANDS = ['Operations', 'People and governance', 'Resources and reporting'];

  function viewHome() {
    var rows = records();
    var s = computeStats(rows);
    var tiles = [
      { href: '#/incidents', nav: 'incidents', icon: 'i-report', title: 'Security incident report',
        desc: 'The incident forms: ' + listNames(INCIDENT_TYPES.map(function (t) {
          return t.name.replace(/\s+incident$/i, '');
        })) + ', each with its own field list.',
        chip: '<span class="chip ok">' + INCIDENT_TYPES.length + ' forms</span>' },
      { href: '#/permissions', nav: 'permissions', icon: 'i-file', title: 'Security permissions',
        desc: 'The permission forms: ' + listNames(Object.keys(PERMS).map(function (k) {
          return PERMS[k].short.toLowerCase();
        })) + ', each with a serial the app generates, the three sign-offs and a blank PDF.',
        chip: '<span class="chip ok">' + Object.keys(PERMS).length + ' forms</span>' },
      { href: '#/incidents/all', nav: 'incidents', icon: 'i-file', title: 'All incidents',
        desc: 'Every incident with its status, its code and its title, newest first.',
        chip: '<span class="chip">' + s.total + ' records</span>' },
      { href: '#/risk', nav: 'risk', icon: 'i-alert', title: 'Risk Assessment',
        desc: 'The risk register, the 5 by 5 matrix and the priority each risk scores.',
        chip: '<span class="chip">' + riskSet().rows.length + ' risks</span>' },
      { href: '#/hierarchy', nav: 'hierarchy', icon: 'i-grid', title: 'Hierarchy',
        desc: 'Who reports to whom: the deputies below, the Security Manager above.',
        chip: '<span class="chip">Reporting line</span>' },
      { href: '#/locations', nav: 'locations', icon: 'i-home', title: 'Zones',
        desc: 'The buildings and properties the workspace covers, shared by every form.',
        chip: '<span class="chip">' + activeLocations().length + ' active</span>' },
      { href: '#/users', nav: 'users', icon: 'i-db', title: 'Users & accounts',
        desc: 'The team list and the screen that creates an account and issues its sign-in.',
        chip: '<span class="chip">' + ACCOUNTS.length + ' accounts</span>' },
      { href: '#/dashboard', nav: 'dashboard', icon: 'i-grid', title: 'Dashboard',
        desc: 'Live counts and breakdowns across every incident recorded in the workspace.',
        chip: '<span class="chip">' + s.total + ' records</span>' },
      { href: '#/reports/individual', nav: 'individual', icon: 'i-file', title: 'Individual report',
        desc: 'A single incident as a formal report, ready to print or save as PDF.',
        chip: '<span class="chip ok">Ready</span>' },
      { href: '#/reports/statistical', nav: 'statistical', icon: 'i-chart', title: 'Statistical report',
        desc: 'Period statistics by type, status and month, ready to print or save as PDF.',
        chip: '<span class="chip ok">Ready</span>' },
      { href: '#/reports/all-incidents', nav: 'allreports', icon: 'i-report', title: 'All incident reports',
        desc: 'Every incident in one table: reference, type, title, date and time, zone, status, who reported it and the officer, with the totals underneath.',
        chip: '<span class="chip">' + INCIDENT_TYPES.length + ' types</span>' },
      { href: '#/reports/turnover', nav: 'turnover', icon: 'i-chart', title: 'Monthly turnover',
        desc: 'Month by month: who resigned and the rate.',
        chip: '<span class="chip ok">' + ((window.SMAO_HR && window.SMAO_HR.turnover) ? (window.SMAO_HR.turnover().rate).toFixed(1) + '%' : '—') + '</span>' },
      { href: '#/reports/monthly', nav: 'monthly', icon: 'i-chart', title: 'Monthly incidents',
        desc: 'Pick a year and a month in a dialog box, then the report for that month only, with its own totals.',
        chip: '<span class="chip">Month by month</span>' }
    ];
    var MOVED = ['#/incidents', '#/permissions', '#/incidents/all', '#/risk', '#/hierarchy', '#/users',
      '#/reports/all-incidents', '#/reports/monthly', '#/reports/inventory', '#/reports/statistical',
      '#/reports/turnover', '#/due', '#/reports/individual', '#/reports/risk', '#/export'];
    tiles = tiles.filter(function (t) { return canSee(t.nav) && MOVED.indexOf(t.href) < 0; });
    function tileFor(m) {
      return '<a class="tile" href="' + m.items[0][1] + '">' +
        '<span class="tile-icon">' + icon(m.icon) + '</span>' +
        '<div style="min-width:0">' +
          '<h3>' + esc(m.title) + '</h3>' +
          '<div class="cat-sub-list">' + m.items.map(function (it) {
            return '<span><i></i>' + esc(it[0]) + '</span>';
          }).join('') + '</div>' +
          '<div class="tile-foot"><span class="chip sub">1 main category · ' + m.items.length +
            (m.items.length === 1 ? ' subcategory' : ' subcategories') + '</span></div>' +
        '</div>' +
        '<span class="go">' + icon('i-back') + '</span></a>';
    }

    var mainHtml = BANDS.map(function (band) {
      var inBand = MAIN_CATS.filter(function (m) { return m.band === band; });
      if (!inBand.length) return '';
      return '<div class="band-head"><span>' + esc(band) + '</span></div>' +
        '<div class="tiles cat-mains-grid">' + inBand.map(tileFor).join('') + '</div>';
    }).join('');

    var tilesHtml = tiles.map(function (t) {
      return '<a class="tile" href="' + t.href + '">' +
        '<span class="tile-icon">' + icon(t.icon) + '</span>' +
        '<div style="min-width:0">' +
          '<h3>' + esc(t.title) + '</h3>' +
          '<div class="tile-foot">' + t.chip + '</div>' +
        '</div>' +
        '<span class="go">' + icon('i-back') + '</span></a>';
    }).join('');

    var recent = rows.slice(0, 5);
    var recentTable = recent.length
      ? '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        recent.map(function (r) {
          return '<tr><td class="mono"><a href="#/incidents/record/' + esc(r.dbId) + '">' + esc(r.id) + '</a></td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here as soon as an incident is recorded.');

    return {
      title: 'Home',
      html:
        '<section class="hero">' +
          '<h1>' + esc(CONFIG.appName) + '</h1>' +
          '<p>Security incident reporting, live statistics and formal reports in one place. ' +
          'Every section of the workspace opens from a button below.</p>' +
          '<div class="hero-meta">' +
            '<span class="chip ok"><span class="dot"></span>' + INCIDENT_TYPES.length + ' incident forms ready</span>' +
            (navigator.onLine ? '<span class="chip ok">Database ready · Frankfurt</span>'
              : '<span class="chip">No connection · the saved pages are showing</span>') +
          '</div>' +
        '</section>' +
        '<div class="page-head"><div><h1>Main categories</h1>' +
          '<p class="lede" hidden>Every category, in three bands, each with its subcategories inside.</p></div>' +
          '<div class="actions">' + previewToggle() + '</div></div>' +
        mainHtml +
        '<div class="page-head"><div><h1>Sections</h1>' +
          '<p class="lede" hidden>Everything else in the workspace.</p></div></div>' +
        '<div class="tiles">' + tilesHtml + '</div>' +
        '<div class="two-col">' +
          '<section class="card">' +
            '<div class="card-head"><div><h2>Recent incidents</h2>' +
              '<div class="sub" hidden>Newest five records in the workspace</div></div>' +
              '<div class="right">' + previewChip() + '<a class="btn btn-sm" href="#/dashboard">Open dashboard</a></div></div>' +
            recentTable +
          '</section>' +
          '<section class="card">' +
            '<div class="card-head"><h2>Workspace status</h2></div>' +
            '<div class="card-body"><ul class="status-list">' +
              '<li><span class="k">Application</span><span class="v">v' + CONFIG.version + '</span></li>' +
              '<li><span class="k">Incident forms</span><span class="v"><span class="chip ok">' + INCIDENT_TYPES.length +
                ' forms' + (INCIDENT_TYPES.length ? ' · all with fields' : '') + '</span></span></li>' +
              '<li><span class="k">Database</span><span class="v"><span class="chip">Provisioned · saving off</span></span></li>' +
              '<li><span class="k">Records stored</span><span class="v">' + (previewOn ? '— (preview)' : s.total) + '</span></li>' +
              '<li><span class="k">Reports</span><span class="v"><span class="chip ok">Ready</span></span></li>' +
            '</ul></div>' +
          '</section>' +
        '</div>',
      actions: ''
    };
  }

  function previewToggle() {
    return '<button class="btn btn-sm" data-action="toggle-preview" title="Show or hide sample rows for layout review">' +
      (previewOn ? 'Hide sample data' : 'Show sample data') + '</button>';
  }

  function viewIncidents() {
    var rows = records();
    /* One section, one flow. The main categories are the first row; choosing
       one shows its subcategories; choosing a subcategory opens its form
       underneath, on this same screen. */
    var chosenMain = mainCats().filter(function (m) { return m.id === INCPICK.main; })[0] || null;
    var chosenSub = subByCode(INCPICK.sub);
    if (chosenSub && chosenMain && chosenSub.parent_id !== chosenMain.id) chosenSub = null;

    var mainRow = mainCats().map(function (m) {
      var on = chosenMain && chosenMain.id === m.id;
      return '<button class="btn ' + (on ? 'btn-accent' : 'btn-ghost') + ' btn-sm" data-inc-main="' + esc(m.id) + '">' +
        esc(m.name) + '</button>';
    }).join(' ');

    var subRow = chosenMain
      ? '<div class="cat-subs" style="margin-top:10px">' + subsOf(chosenMain.id).map(function (sub) {
          var on = chosenSub && chosenSub.code === sub.code;
          return '<button class="btn ' + (on ? 'btn-sub' : 'btn-ghost') + ' btn-sm" data-inc-sub="' + esc(sub.code) + '">' +
            esc(sub.name) + '</button>';
        }).join(' ') + '</div>'
      : '';

    var subBand = function (sub, main, schema) {
      return '<div class="sub-band">' +
        '<span class="sub-k">Subcategory</span>' +
        '<span class="sub-v">' + esc(sub.name) + '</span>' +
        '<span class="sub-code">' + esc(sub.code) + '</span>' +
        '<span class="sub-main" hidden>' + esc(main ? main.name : '') +
          (schema ? ' · ' + countFields(schema) + ' fields in ' + schema.length + ' sections' : '') + '</span>' +
        '</div>';
    };

    var picker = '<section class="card"><div class="card-head"><div><h2>Choose the incident type</h2>' +
      '<div class="sub" hidden>The main category, then the subcategory: its form opens here</div></div>' +
      '<div class="right"><span class="chip">' + mainCats().length + ' categories · ' +
      cats().filter(function (c) { return c.parent_id; }).length + ' subcategories</span></div></div>' +
      '<div class="card-body"><div class="cat-mains">' + mainRow + '</div>' + subRow + '</div></section>';

    var inlineForm = '';
    if (chosenSub) {
      var tplId = chosenSub.template;
      var tt = typeOf(tplId) || { id: tplId, code: chosenSub.code, name: chosenSub.name };
      var schema = FORM_SCHEMA[tplId];
      inlineForm = schema
        ? subBand(chosenSub, chosenMain, schema) +
          '<div class="actions" style="margin-bottom:12px">' +
            (CONFIG.db.writesEnabled ? '<button class="btn btn-accent" data-action="incident-save" data-type="' + tplId +
              '" data-sub="' + esc(chosenSub.code) + '">' + icon('i-check') + 'Save this report</button>' : '') +
            '<button class="btn btn-ghost" data-inc-clear="1">Choose another type</button>' +
          '</div>' +
          '<div id="save-msg" class="small" style="margin-bottom:8px" hidden></div>' +
          renderForm(tt, schema, chosenSub.code)
        : '<div class="notice warn"><div><strong>This subcategory has no form yet</strong>' +
            '<p>Its template is ' + esc(tplId) + '. Set a template on the category row and the form appears here.</p></div></div>';
    }

    var table = rows.length
      ? '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here as soon as an incident is recorded.');

    return {
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Section one</p>' +
          '<h1>Security incident report</h1>' +
          '<p class="lede">' + mainCats().length + ' main categories and ' +
            cats().filter(function (c) { return c.parent_id; }).length +
            ' subcategories. Pick the main category, then the subcategory: it decides which form opens, and its code goes into the reference.</p>' +
        '</div><div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="notice">' + icon('i-file') +
          '<div><strong>Every subcategory has a form</strong>' +
          '<p>A report saved here goes to the database and to the review queue. The Security Manager sees every saved report; a Deputy sees his own.</p></div></div>' +
        picker + inlineForm +
        '<section class="card">' +
          '<div class="card-head"><div><h2>All incidents</h2>' +
            '<div class="sub" hidden>Every record in the workspace</div></div>' +
            '<div class="right">' + previewChip() + '</div></div>' +
          table +
        '</section>',
      actions: ''
    };
  }

  /* -------------------------------------------------- security permissions */

  /* Two permissions, one design: material coming in (Security Remissions) and
     material going out (Material Exit Permission). The serial is made by the
     app, never typed: two letters, a dash, a number. */
  var PERMS = {
    entry: {
      id: 'entry', title: 'Material Entry Permission', prefix: 'MI', short: 'Material entry',
      blurb: 'Material coming in: the requester, what is brought in, the quantity and the notes.',
      cols: [['SN', 'sn'], ['Items', ''], ['Unit/QTY', 'qty'], ['Notes', '']]
    },
    exit: {
      id: 'exit', title: 'Material Exit Permission', prefix: 'ME', short: 'Material exit',
      blurb: 'Material going out: the requester, what leaves the site, the quantity and the notes.',
      cols: [['SN', 'sn'], ['Items', ''], ['Unit/QTY', 'qty'], ['Notes', '']]
    },
    labour: {
      id: 'labour', title: 'Labour Permission', prefix: 'LP', short: 'Labour',
      blurb: 'Labour coming on site: the company, the people requested and their national ID numbers.',
      company: true,
      cols: [['SN', 'sn'], ['Name', ''], ['National ID No.', ''], ['Company', ''], ['Remarks', '']]
    },
    vehicle: {
      id: 'vehicle', title: 'Vehicle Entry Permission', prefix: 'VE', short: 'Vehicle entry',
      blurb: 'Vehicles coming on site: the driver, the licence or ID, the plate numbers and the colour.',
      cols: [['SN', 'sn'], ['Driver name', ''], ['Driving license or NID', ''], ['Plate numbers', ''], ['Colour', 'colour'], ['Remarks', '']]
    }
  };

  /* The number shown on a blank permission is the one the database will hand
     out next. It is only reserved when the permission is signed (or printed):
     permTake() calls the database and the counter moves there, once. */
  var permAlloc = null;   /* { prefix: 'MI', serial: 12 } for the open document */
  /* The permission record being changed, null on a fresh document. */
  var permEdit = null;

  function permCounter(prefix) {
    var n = 0;
    if (CONFIG.db.mode === 'supabase') {
      if (typeof DB.serials[prefix] === 'number') n = DB.serials[prefix];
      DB.perms.forEach(function (r) { if (r.prefix === prefix && r.serial > n) n = r.serial; });
    } else {
      try { n = parseInt(window.localStorage.getItem('smao.serial.' + prefix) || '0', 10) || 0; } catch (e) { n = 0; }
    }
    return n;
  }
  function permCode(prefix, n) { return prefix + '-' + ('000' + n).slice(-4); }
  function permSerial(prefix, advance) {
    if (permAlloc && permAlloc.prefix === prefix) return permCode(prefix, permAlloc.serial);
    var next = permCounter(prefix) + 1;
    if (advance && CONFIG.db.mode !== 'supabase') {
      try { window.localStorage.setItem('smao.serial.' + prefix, String(next)); } catch (e) {}
    }
    return permCode(prefix, next);
  }
  function permSerialNumber(prefix) { return permCounter(prefix) + 1; }

  /* A permit always prints a prefixed number. Rows made before a prefix was
     stored carry an empty one, so the kind's own prefix stands in: an entry
     permission reads MI-9001, never -9001. */
  function permCodeOf(r) {
    if (!r) return '—';
    var pre = r.prefix || (PERMS[r.kind] && PERMS[r.kind].prefix) || '';
    var n = (r.serial === null || r.serial === undefined || r.serial === '') ? '' : ('000' + r.serial).slice(-4);
    if (pre && n) return pre + '-' + n;
    return pre || n || '—';
  }
  window.SMAO_PERMCODE = permCodeOf;

  /* Reserve the number for the open document from the database. Called when the
     permission is signed and when a blank one is printed, so a printed sheet
     carries a real code and no two sheets ever share one. */
  function permTake(prefix) {
    if (permAlloc && permAlloc.prefix === prefix) return Promise.resolve(permAlloc.serial);
    if (CONFIG.db.mode !== 'supabase') {
      var n = permCounter(prefix) + 1;
      try { window.localStorage.setItem('smao.serial.' + prefix, String(n)); } catch (e) {}
      permAlloc = { prefix: prefix, serial: n };
      return Promise.resolve(n);
    }
    return DB.nextSerial(prefix).then(function (num) {
      permAlloc = { prefix: prefix, serial: num };
      var el = document.getElementById('perm-serial');
      if (el) el.textContent = permCode(prefix, num);
      return num;
    });
  }

  function permRow(n, cols) {
    var cells = '<td class="mono sn">' + n + '</td>';
    for (var i = 1; i < cols.length; i++) {
      cells += '<td><input type="text" autocomplete="off" aria-label="' + esc(cols[i][0]) + '"></td>';
    }
    return '<tr>' + cells + '</tr>';
  }

  function permDoc(p) {
    var serial = permSerial(p.prefix, false);
    var rows = '', i;
    for (i = 1; i <= 6; i++) rows += permRow(i, p.cols);
    var head = p.cols.map(function (c) {
      return '<th' + (c[1] ? ' class="' + c[1] + '"' : '') + '>' + esc(c[0]) + '</th>';
    }).join('');
    var people = [['Name', 'p-name'], ['Title', 'p-title'], ['Department', 'p-dept'], ['Mobile', 'p-mobile'],
                  ['Issue date', 'p-issued'], ['Expiry date', 'p-expiry']]
      .map(function (f) {
        var isDate = f[1] === 'p-expiry' || f[1] === 'p-issued';
        return '<div class="fld"><label class="f-lbl" for="' + f[1] + '">' + f[0] + '</label>' +
          '<input class="inp" id="' + f[1] + '" type="' + (isDate ? 'date' : 'text') + '"' +
          (isDate ? ' placeholder="2027-01-31"' : '') +
          (f[1] === 'p-issued' ? ' value="' + esc(CLOCK().today()) + '"' : '') + ' autocomplete="off"></div>';
      }).join('') +
      /* The site stays as it was; the zone is part of the permit itself: every
         entry permission is issued for a zone, and "Whole site" keeps a permit
         that covers everything valid. */
      '<div class="fld span2"><label class="f-lbl" for="p-zone">Zone this permission covers <span class="req">*</span></label>' +
        '<select class="inp" id="p-zone" required aria-required="true">' +
        '<option value="">Whole site</option>' +
        activeLocations().map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.name) + '</option>'; }).join('') +
        '</select>' +
        '<p class="f-hint" hidden>Required: an entry permission is issued for a zone. Whole site when it covers the whole site.</p></div>';
    var signs = ['Requester', 'HOD', 'Security Manager'].map(function (role) {
      return '<div class="perm-sign">' +
        '<div class="sig-line"></div>' +
        '<div class="sig-role">' + role + '</div>' +
        '<div class="sig-date"><span>Date</span><input type="date" aria-label="Date, ' + role + '"></div>' +
      '</div>';
    }).join('');

    return '<section class="perm-doc" id="perm-doc" data-prefix="' + p.prefix + '" data-perm="' + p.id + '">' +
      '<div class="perm-head">' +
        '<div class="perm-title">' + esc(p.title) + '</div>' +
        '<div class="perm-serial" id="perm-serial">' + esc(serial) + '</div>' +
      '</div>' +
      '<div class="perm-people">' + people + '</div>' +
      (p.company
        ? '<div class="perm-company"><label class="f-lbl" for="p-company">Company name</label>' +
          '<input class="inp" id="p-company" type="text" autocomplete="off"></div>'
        : '') +
      '<div class="table-wrap"><table class="data perm-items">' +
        '<thead><tr>' + head + '</tr></thead>' +
        '<tbody id="perm-rows">' + rows + '</tbody></table></div>' +
      '<div class="perm-add"><button class="btn btn-sm" data-action="perm-add-row">+ Add row</button></div>' +
      '<div class="perm-remarks">' +
        '<div class="lbl">Remarks</div>' +
        '<div class="dotted"></div><div class="dotted"></div><div class="dotted"></div>' +
      '</div>' +
      '<div class="perm-signs">' + signs + '</div>' +
      '<div class="perm-foot">' + esc(CONFIG.appName) + ' · ' + esc(CONFIG.subName || '') +
        '<span>' + esc(CONFIG.rights || '') + '</span></div>' +
    '</section>';
  }

  function viewPermissions() {
    var tiles = [PERMS.entry, PERMS.exit, PERMS.labour, PERMS.vehicle].map(function (p) {
      return '<a class="tile" href="#/permissions/' + p.id + '">' +
        '<span class="tile-icon">' + icon('i-file') + '</span>' +
        '<div style="min-width:0"><h3>' + esc(p.title) + '</h3>' +
          '<div class="tile-foot"><span class="chip ok">' + p.prefix + ' serial</span></div></div>' +
        '<span class="go">' + icon('i-back') + '</span></a>';
    }).join('');
    return {
      title: 'Security permissions',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p>' +
          '<h1>Security permissions</h1>' +
          '<p class="lede">Four permissions on one design: material coming in, material going out, labour and vehicles. ' +
          'Each carries its own generated serial, the requester block, the items table, the remarks and the three sign-offs.</p>' +
        '</div></div>' +
        '<div class="tiles">' + tiles + '</div>' + permRegister(),
      actions: ''
    };
  }

  /* The last permission of this kind signed on this device, shown so the next
     one is never issued twice by accident. */
  function permSignedNotice(p) {
    var last = null;
    DB.perms.forEach(function (r) { if (r.prefix === p.prefix && (!last || r.serial > last.serial)) last = r; });
    if (!last) return '';
    return '<div class="notice ok" hidden>' + icon('i-check') +
      '<div><strong>' + esc(permCodeOf(last)) + ' is the last one signed</strong>' +
      '<p>' + esc(last.holder || 'No holder recorded') + ' · signed by ' + esc(last.signed_by || '—') +
      ' on ' + esc(fmtStamp(last.signed_at)) + '. The next one takes the following number.</p></div></div>';
  }

  /* The issued permissions are read a page at a time from the database, with
     the search and the year done there: the register is one of the lists that
     grows for years. */
  var PERM_LIST = null, PERM_YEAR = '';

  function permListState() {
    if (!PERM_LIST) {
      PERM_LIST = window.SMAO_PAGED.state({
        table: 'permissions', select: 'id,prefix,serial,kind,holder,holder_person_id,issued_at,expiry_date,signed_by,signed_at,status',
        order: 'signed_at.desc', search: ['holder', 'purpose', 'signed_by'],
        dateCol: 'issued_at', dateLabel: 'Issue date', key: 'perm'
      });
    }
    return PERM_LIST;
  }

  function permFilters() {
    if (!PERM_YEAR) return '';
    return 'signed_at=gte.' + PERM_YEAR + '-01-01&signed_at=lt.' + (Number(PERM_YEAR) + 1) + '-01-01';
  }

  function permRegister() {
    window.setTimeout(loadPermPage, 0);
    return '<section class="card"><div class="card-head"><div><h2>Issued permissions</h2>' +
      '<div class="sub" hidden>Read from the database a page at a time</div></div>' +
      '<div class="right">' + yearPicker('perm-year') + '</div></div>' +
      '<div class="card-body" id="perm-live"><p class="muted">Reading the register…</p></div></section>';
  }

  function loadPermPage() {
    if (!window.SMAO_PAGED) return;
    window.SMAO_PAGED.css();
    var st = permListState();
    st.filters = permFilters();
    var box = document.getElementById('perm-live');
    if (!box) return;
    var y = document.getElementById('perm-year');
    if (y) {
      y.value = PERM_YEAR;
      y.addEventListener('change', function () {
        PERM_YEAR = y.value; st.page = 0; loadPermPage();
      });
    }
    box.innerHTML = '<p class="muted">Reading the register…</p>';
    window.SMAO_PAGED.fetch(st).then(function () {
      var table = st.error
        ? '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>'
        : (st.rows.length
          ? '<div class="table-wrap"><table class="data"><thead><tr><th>Serial</th><th>Kind</th><th>Holder</th><th>Issued</th><th>Expires</th><th>Signed by</th><th>Signed</th><th></th></tr></thead><tbody>' +
            st.rows.map(function (r) {
              return '<tr><td class="mono"><a href="#/permissions/record/' + esc(r.id) + '">' + esc(permCodeOf(r)) + '</a></td>' +
                '<td>' + esc((PERMS[r.kind] && PERMS[r.kind].short) || r.kind) + '</td>' +
                '<td>' + xref('person', r.holder_person_id, r.holder || '—') + '</td>' +
                '<td class="mono">' + (r.issued_at ? esc(fmtDate(r.issued_at)) : '<span class="muted">—</span>') + '</td>' +
                '<td class="mono">' + (r.expiry_date
                  ? esc(fmtDate(r.expiry_date)) + ' ' + window.SMAO_PAGED.lapseChip(r.expiry_date, 30)
                  : '<span class="muted">no date</span>') + '</td>' +
                '<td>' + esc(r.signed_by || '—') + '</td>' +
                '<td class="muted">' + esc(fmtStamp(r.signed_at)) + '</td>' +
                '<td class="right">' + (canEditIncident()
                  ? '<a class="btn btn-sm btn-ghost" href="#/permissions/edit/' + esc(r.id) + '">Edit</a>' : '') + '</td></tr>';
            }).join('') + '</tbody></table></div>'
          : '<p class="muted">Nothing signed yet' + (PERM_YEAR ? ' in ' + esc(PERM_YEAR) : '') + '.</p>');
      box.innerHTML = window.SMAO_PAGED.controls(st, { label: 'permissions', placeholder: 'Search holder, purpose, signer' }) + table;
      window.SMAO_PAGED.wire(box, st, loadPermPage);
    });
  }

  /* A signed permission, read only. The serial opens it; the Edit button is
     the only way in to a change. */
  function zoneNameOf(id) {
    if (!id) return 'Whole site';
    var hit = (typeof activeLocations === 'function' ? activeLocations() : []).filter(function (l) { return l.id === id; })[0];
    return hit ? hit.name : id;
  }

  function viewPermissionRecord(params) {
    var id = decodeURIComponent(params[1]);
    function line(k, v) { return '<tr><th scope="row">' + esc(k) + '</th><td>' + v + '</td></tr>'; }
    return {
      title: 'Permission record',
      html: '<div id="perm-rec-root"><section class="card"><div class="card-body"><p class="muted">Reading the permission…</p></div></section></div>',
      actions: '',
      after: function () {
        DB.getPermission(id).then(function (r) {
          var box = document.getElementById('perm-rec-root');
          if (!box) return;
          if (!r) { box.innerHTML = '<section class="card"><div class="card-body"><p>That permission is not on the register.</p></div></section>'; return; }
          var d = r.data || {};
          var pk = PERMS[r.kind] || { title: r.kind, cols: [] };
          var items = d.items || [];
          var itemTable = items.length
            ? '<div class="table-wrap"><table class="data"><thead><tr>' +
                (pk.cols || []).map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
                items.map(function (row, i) {
                  return '<tr><td class="mono">' + (i + 1) + '</td>' +
                    row.map(function (v) { return '<td>' + esc(v || '') + '</td>'; }).join('') + '</tr>';
                }).join('') + '</tbody></table></div>'
            : '<p class="muted" hidden>No lines recorded.</p>';
          box.innerHTML =
            '<div class="page-head"><div><p class="eyebrow">Security permissions</p><h1>' + esc(permCodeOf(r)) + '</h1></div>' +
              '<div class="actions">' +
                (canEditIncident() ? '<a class="btn btn-accent" href="#/permissions/edit/' + esc(r.id) + '">Edit</a>' : '') +
                '<a class="btn btn-ghost" href="#/permissions">All permissions</a></div></div>' +
            '<section class="card"><div class="card-head"><div><h2>' + esc(pk.title || '') + '</h2></div>' +
              '<div class="right"><span class="chip ok">' + esc(r.status || '') + '</span></div></div>' +
              '<div class="card-body"><div class="table-wrap"><table class="data"><tbody>' +
                line('Serial', '<span class="mono">' + esc(permCodeOf(r)) + '</span>') +
                line('Kind', esc(pk.title || r.kind || '')) +
                line('Holder', esc(r.holder || '—')) +
                line('Department', esc(d.department || '—')) +
                line('Mobile', esc(d.mobile || '—')) +
                line('Company', esc(d.company || '—')) +
                line('Zone', esc(zoneNameOf(r.zone_id))) +
                line('Issued', esc(r.issued_at ? fmtDate(r.issued_at) : '—')) +
                line('Expires', esc(r.expiry_date ? fmtDate(r.expiry_date) : '—')) +
                line('Signed by', esc(r.signed_by || '—')) +
                line('Signed at', esc(r.signed_at ? fmtStamp(r.signed_at) : '—')) +
              '</tbody></table></div></div></section>' +
            '<section class="card"><div class="card-head"><div><h2>Lines</h2></div></div>' +
              '<div class="card-body">' + itemTable + '</div></section>';
        }).catch(function (e) {
          var box = document.getElementById('perm-rec-root');
          if (box) box.innerHTML = '<section class="card"><div class="card-body"><p>The permission could not be read: ' + esc(e.message) + '</p></div></section>';
        });
      }
    };
  }

  /* The permission opened for a change: the same document, filled with what the
     record already carries, and Save changes instead of Sign and save. */
  function viewPermissionEdit(params) {
    var id = decodeURIComponent(params[1]);
    return {
      title: 'Edit permission',
      html: '<div id="perm-edit-root"><section class="card"><div class="card-body"><p class="muted">Reading the permission…</p></div></section></div>',
      actions: '',
      after: function () {
        DB.getPermission(id).then(function (row) {
          var box = document.getElementById('perm-edit-root');
          if (!box) return;
          if (!row) { box.innerHTML = '<section class="card"><div class="card-body"><p>That permission is not on the register.</p></div></section>'; return; }
          if (!canEditIncident()) { box.innerHTML = '<section class="card"><div class="card-body"><p>Your role cannot change this permission.</p></div></section>'; return; }
          permEdit = row;
          var out = viewPermission(['', row.kind || 'entry']);
          box.innerHTML = out.html;
          if (out.after) out.after();
        }).catch(function (e) {
          var box = document.getElementById('perm-edit-root');
          if (box) box.innerHTML = '<section class="card"><div class="card-body"><p>The permission could not be read: ' + esc(e.message) + '</p></div></section>';
        });
      }
    };
  }

  /* The record put back into the document, so a change starts from what was
     signed instead of a blank page. */
  function permFill(rec) {
    if (!rec) return;
    var set = function (id, v) { var e = document.getElementById(id); if (e && v != null) e.value = v; };
    var d = rec.data || {};
    set('p-name', rec.holder);
    set('p-title', d.title);
    set('p-dept', d.department);
    set('p-mobile', d.mobile);
    set('p-issued', rec.issued_at ? String(rec.issued_at).slice(0, 10) : '');
    set('p-expiry', rec.expiry_date ? String(rec.expiry_date).slice(0, 10) : '');
    set('p-zone', rec.zone_id || '');
    set('p-company', d.company);
    var serialEl = document.getElementById('perm-serial');
    if (serialEl) serialEl.textContent = permCodeOf(rec);
    var items = d.items || [];
    items.forEach(function (row, i) {
      var trs = Array.prototype.slice.call(document.querySelectorAll('#perm-rows tr'));
      var tr = trs[i];
      if (!tr) {
        var addBtn = document.querySelector('[data-action="perm-add-row"]');
        if (addBtn) addBtn.click();
        trs = Array.prototype.slice.call(document.querySelectorAll('#perm-rows tr'));
        tr = trs[i];
      }
      if (!tr) return;
      Array.prototype.slice.call(tr.querySelectorAll('input')).forEach(function (inp, j) { inp.value = row[j] || ''; });
    });
  }

  function viewPermission(params) {
    permAlloc = null;
    var key = params[1] === 'in' ? 'entry' : (params[1] === 'out' ? 'exit' : params[1]);
    var p = PERMS[key];
    crumbsFor(['Permissions', p.short]);
    return {
      title: p.title,
      html: '<div class="page-head"><div>' +
          '<p class="eyebrow">Security permissions</p>' +
          '<h1>' + esc(p.title) + '</h1>' +
          '<p class="lede">' + esc(p.blurb) + '</p>' +
        '</div><div class="actions">' +
          (CONFIG.db.writesEnabled
            ? (permEdit
              ? '<button class="btn btn-accent" data-action="perm-update" data-perm="' + p.id + '">' + icon('i-check') + 'Save changes</button>'
              : '<button class="btn btn-accent" data-action="perm-save" data-perm="' + p.id + '">' + icon('i-check') + 'Sign and save</button>')
            : '') +
          '<button class="btn" data-action="perm-print">' + icon('i-print') + 'Print this permission</button>' +
          '<a class="btn" href="forms/perm-' + p.id + '-blank.pdf" download>' + icon('i-print') + 'Blank form (PDF)</a>' +
          '<a class="btn btn-ghost" href="#/permissions">' + icon('i-back') + 'All permissions</a></div></div>' +
        '<div class="notice info">' + icon('i-report') +
          '<div><strong>Serial ' + p.prefix + ' is made by the app</strong>' +
          '<p>Two letters and a number, never typed. Each permission type keeps its own running number in the database, ' +
          'so a code is never reused: not after a reload, not in another browser, not when two people issue at once. ' +
          'Sign and save takes the next number and records who signed it and when; the paper carries the same serial.</p></div></div>' +
        (permSignedNotice(p) || '') +
        permDoc(p),
      actions: '',
      after: function () { permFill(permEdit); }
    };
  }

  /* A saved draft opened for editing: the record being changed and the answers
     it already carries. Null on a fresh form. */
  var editingDraft = null;

  function viewDraftEdit(params) {
    var want = decodeURIComponent(params[1]);
    var row = records().filter(function (r) { return String(r.dbId) === want || String(r.id) === want; })[0];
    if (!row) {
      return { title: 'Draft not found', html: '<div class="page-head"><div><p class="eyebrow">Security incident report</p>' +
        '<h1>Draft not found</h1><p class="lede" hidden>That report is no longer on the register.</p></div>' +
        '<div class="actions"><a class="btn" href="#/incidents/all">All incidents</a></div></div>' };
    }
    editingDraft = { dbId: row.dbId, type: row.type, data: row.fields || row.data || {} };
    var out = viewForm([params[0], row.type]);
    out.title = 'Edit draft · ' + (row.title || row.id || '');
    return out;
  }

  /* The saved answers are put back into the form, so a draft continues where it
     stopped instead of being retyped. */
  function prefillDraft() {
    if (!editingDraft) return;
    var data = editingDraft.data || {};
    Object.keys(data).forEach(function (fid) {
      var v = data[fid];
      var els = fieldNodes(fid);
      if (!els.length) return;
      if (els.length === 2 && els[1].getAttribute('data-part') === 'time') {
        var parts = String(v).split('T');
        els[0].value = parts[0] || '';
        els[1].value = parts[1] || '';
        els[0].dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      var el = els[0];
      if (el.type === 'checkbox') {
        var want = Array.isArray(v) ? v : [v];
        els.forEach(function (e) { e.checked = want.indexOf(e.value) >= 0; });
        if (els[0]) els[0].dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      if (el.type === 'radio') {
        els.forEach(function (e) { e.checked = String(e.value) === String(v); });
        if (els[0]) els[0].dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      el.value = v == null ? '' : v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function viewForm(params) {
    /* The route carries the subcategory code (GLF, KID, TPF …). The code names
       the template that opens; an old template id still works. */
    var sub = subByCode(params[1]);
    var templateId = sub ? sub.template : params[1];
    var t = typeOf(templateId) || { id: templateId, name: (sub ? sub.name : templateId), blurb: '' };
    var mainCat = sub ? catById(sub.parent_id) : null;
    crumbsFor(['Security incident report', sub ? sub.name : t.name]);
    var schema = withDocs(withPerson(FORM_SCHEMA[t.id])) || [];
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Security incident report</p>' +
        '<h1>' + esc(sub ? sub.name : t.name) + '</h1>' +
        '<p class="lede" hidden>' + esc(mainCat ? mainCat.name + ' · ' + sub.name : t.blurb) +
          (sub ? ' · reference code ' + esc(sub.code) : '') + '</p>' +
      '</div><div class="actions">' +
        (CONFIG.db.writesEnabled ? '<button class="btn btn-accent" data-action="incident-save" data-type="' + t.id +
          '" data-sub="' + esc(sub ? sub.code : '') + '">' + icon('i-check') + 'Save this report</button>' : '') +
        '<button class="btn" data-action="blank-pdf" data-type="' + t.id + '">' + icon('i-print') + 'Blank form (PDF)</button>' +
        (WORD_READY.indexOf(t.id) >= 0
          ? '<button class="btn btn-ghost" data-action="form-docx" data-type="' + t.id + '">Blank form (Word)</button>' : '') +
        '<a class="btn btn-ghost" href="#/incidents">' + icon('i-back') + 'All forms</a></div></div>';

    if (!schema) {
      return {
        title: t.name,
        html: head +
          '<div class="notice warn">' + icon('i-alert') +
            '<div><strong>This form has no fields yet</strong>' +
            '<p>The field list is taken from your incident template and confirmed with you before anything is fixed here. ' +
            'Until then the form cannot be saved, and no incident data is stored.</p></div></div>' +
          '<section class="card"><div class="card-head"><div><h2>Form fields</h2>' +
            '<div class="sub" hidden>Populated from the incident template</div></div>' +
            '<div class="right"><span class="chip pending">Pending</span></div></div>' +
            '<div class="card-body"><div class="pending-box">' +
              '<div class="pb-icon">' + icon('i-report') + '</div>' +
              '<h4>Field set pending</h4>' +
              '<p>The sections and fields of the template will be listed here, in the template own order, for your review before they are built.</p>' +
              '<div class="skeleton" aria-hidden="true">' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
              '</div></div></div>' +
            '<div class="card-foot">' +
              '<button class="btn btn-accent" disabled aria-disabled="true" title="Disabled until the form fields are agreed">Save incident</button>' +
              '<a class="btn btn-ghost" href="#/incidents">Cancel</a></div></section>',
        actions: ''
      };
    }

    return {
      title: t.name,
      html: head +
        (sub ? '<div class="sub-band">' +
          '<span class="sub-k">Subcategory</span>' +
          '<span class="sub-v">' + esc(sub.name) + '</span>' +
          '<span class="sub-code">' + esc(sub.code) + '</span>' +
          '<span class="sub-main">' + esc(mainCat ? mainCat.name : '') + ' · ' +
            countFields(schema) + ' fields in ' + schema.length + ' sections</span>' +
        '</div>' : '') +
        '<div class="form-body" data-form="' + t.id + '">' + renderForm(t, schema, sub ? sub.code : null) + '</div>' +
        '<div class="form-actions">' +
          '<button class="btn btn-accent" data-action="incident-save" data-type="' + t.id + '">' + icon('i-report') + 'Save incident</button>' +
          '<button class="btn" data-action="validate">Review fields</button>' +
          '<button class="btn" data-action="blank-pdf" data-type="' + t.id + '">' + icon('i-print') + 'Blank form (PDF)</button>' +
        (WORD_READY.indexOf(t.id) >= 0
          ? '<button class="btn btn-ghost" data-action="form-docx" data-type="' + t.id + '">Blank form (Word)</button>' : '') +
          '<a class="btn btn-ghost" href="#/incidents">Cancel</a>' +
          '<span class="form-count" id="form-count"></span>' +
        '</div>',
      actions: '',
      after: function () {
        prefillDraft();
        syncConditions(); validateAll(false); updateCounters();
        var b = document.querySelector('[data-action="incident-save"]');
        if (b && editingDraft) {
          b.setAttribute('data-action', 'incident-update');
          b.setAttribute('data-id', editingDraft.dbId);
          b.innerHTML = 'Save the draft';
        }
      }
    };
  }

  function countFields(schema) {
    return schema.reduce(function (n, sec) { return n + sec.fields.length; }, 0);
  }

  /* Every incident form carries the person it is about: name, then the badge or
     ID number, which is optional and never blocks a save. The section is added
     once, whatever the template. */
  var PERSON_SECTION = { id: 'person', title: 'Person involved', fields: [
    { id: 'person_kind', label: 'Person category', type: 'select', required: true,
      options: ['Security personnel', 'Outsider', 'National Sky', 'Normal company', 'Labour'],
      hint: 'Security personnel: taken from the registered people, and the record fills from theirs. Outsider: badge or ID typed by hand and optional, plus the company. National Sky and Normal company: the organisation is recorded in the company field. Labour: recorded in the labour field' },
    { id: 'person_name', label: 'Name', type: 'text', picker: 'person',
      when: { field: 'person_kind', in: ['Security personnel', 'Outsider'] },
      hint: 'Type two letters: a name already recorded is offered, and a new one is kept for next time' },
    { id: 'company_name', label: 'Company name', type: 'text', picker: 'company',
      when: { field: 'person_kind', in: ['Outsider', 'National Sky', 'Normal company'] },
      hint: 'Type two letters: a company already recorded is offered, and a new one is kept for next time' },
    { id: 'labour_name', label: 'Labour name', type: 'text', picker: 'company',
      when: { field: 'person_kind', is: 'Labour' },
      hint: 'Type two letters: labour already recorded is offered, and a new one is kept for next time' },
    { id: 'person_badge', label: 'Badge or ID number (optional)', type: 'text',
      when: { field: 'person_kind', in: ['Security personnel', 'Outsider'] },
      hint: 'Leave it empty if there is no badge or ID' }
  ] };

  /* A report that names photos or documents carries a declaration instead of an
     upload: the file itself is not stored yet, so the person who checked it says
     so, with the date, on the record. */
  var DOC_SECTION = { id: 'docs', title: 'Attachments checked', fields: [
    { id: 'attachments_checked', label: 'Attachments checked and verified', type: 'yesno', wide: true,
      hint: 'Yes once the photos and documents named on this report have been checked against the record' },
    { id: 'checked_by', label: 'Checked by', type: 'text' },
    { id: 'checked_on', label: 'Date checked', type: 'date' }
  ] };

  function withDocs(schema) {
    if (!schema || !schema.length) return schema;
    var names = schema.some(function (sec) {
      return sec.fields.some(function (f) { return f.type === 'files'; });
    });
    if (!names) return schema;
    if (schema.some(function (sec) { return sec.id === 'docs'; })) return schema;
    return schema.concat([DOC_SECTION]);
  }

  function withPerson(schema) {
    if (!schema || !schema.length) return schema;
    if (schema[0].id !== 'incident') return schema;
    if (schema.some(function (sec) { return sec.id === 'person'; })) return schema;
    return [schema[0], PERSON_SECTION].concat(schema.slice(1));
  }

  function renderForm(t, schema, refCode) {
    touchedFields = {};
    schema = withDocs(withPerson(schema)) || [];
    /* The preview carries the code the save will actually use: the
       subcategory's code when a subcategory was chosen. */
    var ref = (refCode || t.code) + '-' + CLOCK().today().slice(0, 4) + '-0001';
    var sections = schema.map(function (sec, i) {
      var required = sec.fields.filter(function (f) { return f.required; }).length;
      return '<section class="card f-section"' +
        (sec.when ? ' data-sec-when="' + sec.when.field + ':' + sec.when.is + '"' : '') + '>' +
        '<div class="card-head"><h2><span class="sec-n">' + (i + 1) + '</span>' + esc(sec.title) + '</h2>' +
          '<div class="right"><span class="chip">' + sec.fields.length + (sec.fields.length === 1 ? ' field' : ' fields') +
          (required ? ' · ' + required + ' required' : '') + '</span></div></div>' +
        '<div class="card-body"><div class="f-grid">' +
          sec.fields.map(function (f) { return renderField(f, ref); }).join('') +
        '</div></div></section>';
    }).join('');
    return sections;
  }

  function renderField(f, ref) {
    var id = 'f-' + f.id;
    var attrs = ' id="' + id + '" name="' + f.id + '" data-field="' + f.id + '"';
    var req = f.required ? '<span class="req" aria-hidden="true">*</span>' : '';
    var when = f.when ? ' data-when="' + f.when.field + ':' +
      (f.when.in ? f.when.in.join('|') : f.when.is) + '"' : '';
    if (f.picker === 'person') attrs += ' data-person-picker="1"';
    /* A person is chosen from the manpower register: the name, with the
       employee number beside it. The name is what the record keeps. */
    var personSelect = '';
    if (f.picker === 'person') {
      var reg = (window.SMAO && window.SMAO.db && window.SMAO.db.people) || [];
      if (reg.length) {
        personSelect = '<select class="inp"' + attrs + '><option value="">— choose a person —</option>' +
          reg.map(function (p) {
            var nm = [p.first_name, p.middle_name, p.family_name].filter(Boolean).join(' ');
            return '<option value="' + esc(nm) + '">' + esc(nm + (p.code ? ' · ' + p.code : '')) + '</option>';
          }).join('') + '</select>';
      }
    }
    if (f.picker === 'company') attrs += ' data-person-picker="1" data-registry="company"';
    var control = '', group = false;
    switch (f.type) {
      case 'auto':
        control = '<div class="inp auto" id="' + id + '">' + esc(f.value || ref) + '</div>';
        break;
      case 'text':
        control = personSelect || ('<input class="inp" type="text" autocomplete="off"' + attrs + '>');
        break;
      case 'date':
        control = '<input class="inp" type="date"' + attrs + '>';
        break;
      case 'datetime':
        /* Two boxes, not the browser's own picker: that one prints AM/PM in some
           locales. A date, then a time typed as HH:MM on the 24-hour clock. */
        control = '<div class="dtpair">' +
          '<input class="inp dt-date" type="date"' + attrs + '>' +
          '<input class="inp dt-time" type="text" inputmode="numeric" maxlength="5" placeholder="HH:MM" ' +
            'data-field="' + f.id + '" data-part="time" aria-label="' + esc(f.label) + ', 24 hour time">' +
          '<span class="dt-hint">time, 24h</span>' +
          '</div>';
        break;
      case 'number':
        control = '<input class="inp" type="number" min="' + (f.min === undefined ? 0 : f.min) +
          '" step="' + (f.step || '1') + '"' + (f.value !== undefined ? ' value="' + f.value + '"' : '') + attrs + '>';
        break;
      case 'money':
        control = '<div class="money"><input class="inp" type="number" min="0" step="' + (f.step || '0.01') + '"' + attrs + '>' +
          '<select class="inp ccy" id="' + id + '-ccy" aria-label="Currency">' +
          CURRENCIES.map(function (c) { return '<option' + (c === 'EGP' ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
          '</select></div>';
        break;
      case 'textarea':
        control = '<textarea class="inp ta' + (f.tall ? ' ta-lg' : '') + '" rows="' + (f.rows || 3) + '"' +
          (f.max ? ' maxlength="' + f.max + '"' : '') + attrs + '></textarea>' +
          (f.counter ? '<div class="counter" id="c-' + f.id + '" aria-live="polite"></div>' : '');
        break;
      case 'location':
        control = '<select class="inp"' + attrs + '><option value="">Select a location</option>' +
          activeLocations().map(function (l) {
            return '<option' + (f.value === l.name ? ' selected' : '') + '>' + esc(l.name) + '</option>';
          }).join('') +
          (f.value && !activeLocations().some(function (l) { return l.name === f.value; })
            ? '<option selected>' + esc(f.value) + ' (retired)</option>' : '') +
          '</select>';
        break;
      case 'select':
        control = '<select class="inp"' + attrs + '><option value="">Select</option>' +
          f.options.map(function (o) {
            return '<option' + (f.value === o ? ' selected' : '') + '>' + esc(o) + '</option>';
          }).join('') + '</select>';
        break;
      case 'yesno':
        group = true;
        control = '<div class="radio-row">' + [['yes', 'Yes'], ['no', 'No']].map(function (o) {
          return '<label class="rdo"><input type="radio" name="' + f.id + '" data-field="' + f.id + '" value="' + o[0] + '"><span>' + o[1] + '</span></label>';
        }).join('') + '</div>';
        break;
      case 'radio':
        group = true;
        control = '<div class="radio-row">' + f.options.map(function (o) {
          return '<label class="rdo"><input type="radio" name="' + f.id + '" data-field="' + f.id + '" value="' + esc(o.v) + '"><span>' + esc(o.t) + '</span></label>';
        }).join('') + '</div>';
        break;
      case 'checks':
        group = true;
        control = '<div class="check-grid' + (f.compact ? ' compact' : '') + '">' + f.options.map(function (o) {
          return '<label class="chk"><input type="checkbox" name="' + f.id + '" data-field="' + f.id + '" value="' + esc(o) + '"><span>' + esc(o) + '</span></label>';
        }).join('') + '</div>';
        break;
      case 'files':
        group = true;
        control = '<div class="file-drop"><input type="file" multiple disabled id="' + id + '">' +
          '<span class="small muted" hidden>Photo and document upload is not open yet</span></div>';
        break;
    }
    return '<div class="fld' + (f.wide ? ' wide' : '') + '"' + when + '>' +
      (group
        ? '<span class="f-lbl">' + esc(f.label) + req + '</span>'
        : '<label class="f-lbl" for="' + id + '">' + esc(f.label) + req + '</label>') +
      control +
      (f.hint ? '<div class="hint">' + esc(f.hint) + '</div>' : '') +
      '<div class="err" id="e-' + f.id + '" role="alert"></div>' +
    '</div>';
  }

  function currentSchema() {
    var host = document.querySelector('[data-form]');
    return host ? FORM_SCHEMA[host.getAttribute('data-form')] : null;
  }

  function fieldNodes(fid) {
    return Array.prototype.slice.call(document.querySelectorAll('[data-field="' + fid + '"]'));
  }

  function fieldValue(fid) {
    var els = fieldNodes(fid);
    if (!els.length) return '';
    var el = els[0];
    /* A date and a time in two boxes are one value: YYYY-MM-DDTHH:MM. */
    if (els.length === 2 && els[1].getAttribute('data-part') === 'time') {
      var dpart = String(els[0].value || '').trim();
      var tpart = String(els[1].value || '').trim();
      if (!dpart) return '';
      if (!tpart) return dpart;
      return dpart + 'T' + tpart;
    }
    if (el.type === 'checkbox') {
      return els.filter(function (e) { return e.checked; }).map(function (e) { return e.value; });
    }
    if (el.type === 'radio') {
      var picked = els.filter(function (e) { return e.checked; })[0];
      return picked ? picked.value : '';
    }
    return String(el.value || '').trim();
  }

  function fieldDef(fid) {
    var schema = currentSchema();
    if (!schema) return null;
    var found = null;
    schema.forEach(function (sec) {
      sec.fields.forEach(function (f) { if (f.id === fid) found = f; });
    });
    return found;
  }

  /* Character counter under the long free-text boxes. */
  function updateCounters() {
    Array.prototype.forEach.call(document.querySelectorAll('.counter'), function (el) {
      var fid = el.id.slice(2);
      var v = fieldValue(fid);
      var len = (typeof v === 'string' ? v : '').length;
      var f = fieldDef(fid);
      el.textContent = len.toLocaleString('en-GB') + (len === 1 ? ' character' : ' characters') +
        (f && f.max ? ' · ' + f.max.toLocaleString('en-GB') + ' max' : '');
      el.className = 'counter' + (f && f.max && len > f.max * 0.9 ? ' near' : '');
    });
  }

  function isVisible(f) {
    if (!f.when) return true;
    var v = fieldValue(f.when.field);
    if (f.when.in) return f.when.in.indexOf(v) >= 0;
    return v === f.when.is;
  }

  function setError(fid, msg) {
    var box = document.getElementById('e-' + fid);
    var els = fieldNodes(fid);
    if (box) box.textContent = msg || '';
    els.forEach(function (el) {
      if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    });
    var wrap = box && box.parentElement;
    if (wrap) wrap.classList.toggle('has-error', !!msg);
  }

  function syncConditions() {
    var matches = function (attr) {
      var i = attr.indexOf(':');
      var field = attr.slice(0, i), wanted = attr.slice(i + 1).split('|');
      return wanted.indexOf(fieldValue(field)) >= 0;
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-when]'), function (el) {
      el.hidden = !matches(el.getAttribute('data-when'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sec-when]'), function (el) {
      el.hidden = !matches(el.getAttribute('data-sec-when'));
    });
    /* Renumber the section badges so a hidden section leaves no gap. */
    var n = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.f-section'), function (sec) {
      if (sec.hidden) return;
      n += 1;
      var badge = sec.querySelector('.sec-n');
      if (badge) badge.textContent = n;
    });
  }

  var touchedFields = {};

  function validateAll(showErrors) {
    var schema = currentSchema();
    if (!schema) return { invalid: 0, done: 0, total: 0 };
    if (showErrors === undefined) showErrors = true;
    var invalid = 0, done = 0, total = 0;
    schema.forEach(function (sec) {
      sec.fields.forEach(function (f) {
        if (f.type === 'auto' || f.type === 'files') return;
        var visible = isVisible(f);
        var v = fieldValue(f.id);
        var empty = Array.isArray(v) ? v.length === 0 : v === '';
        if (!visible) { setError(f.id, ''); return; }
        if (f.required) total += 1;
        var msg = '';
        if (f.required && empty) msg = 'This field is required.';
        else if (f.type === 'number' && !empty && Number(v) < (f.min === undefined ? 0 : f.min)) {
          msg = 'Enter a number of ' + (f.min === undefined ? 0 : f.min) + ' or more.';
        } else if (f.type === 'money' && !empty && Number(v) < 0) {
          msg = 'Value cannot be negative.';
        }
        if (!msg && f.type === 'datetime' && !empty) {
          var parts = fieldNodes(f.id);
          var tBox = parts.length === 2 ? parts[1] : null;
          var tVal = tBox ? String(tBox.value || '').trim() : '';
          if (tBox && !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(tVal)) {
            msg = tVal ? 'Write the time as HH:MM on the 24-hour clock, for example 14:05.' : 'Add the time as HH:MM.';
          }
        }
        if (!msg && f.type === 'datetime' && !empty) {
          var other = f.id === 'reported_at' ? fieldValue('incident_at') : '';
          if (other && new Date(v) < new Date(other)) msg = 'Reported time is before the incident time.';
        }
        if (showErrors === true || (showErrors === 'touched' && touchedFields[f.id])) setError(f.id, msg);
        else if (!msg) setError(f.id, '');
        if (msg) invalid += 1;
        if (f.required && !empty && !msg) done += 1;
      });
    });
    var counter = document.getElementById('form-count');
    if (counter) {
      counter.className = 'form-count' + (invalid ? ' bad' : '');
      counter.innerHTML = done + ' of ' + total + ' required fields complete' +
        (invalid && showErrors === true ? ' <strong>· ' + invalid + ' to fix</strong>' : '');
    }
    return { invalid: invalid, done: done, total: total };
  }

  function focusFirstError() {
    var el = document.querySelector('.fld.has-error .inp, .fld.has-error input');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ------------------------------------------------------------ dashboard */

  /* ------------------------------------------------------- all incidents */

  /* Who may change a record. Everybody else opens it and reads it. */
  function canEditIncident() {
    var s = AUTH.session() || {};
    return ['security_manager', 'administrator', 'deputy_security_manager'].indexOf(s.role) >= 0;
  }

  /* One incident, read only: the reference opens the record itself, and the
     record carries its own Edit button. Nothing on this page writes. */
  function viewIncidentRecord(params) {
    var want = decodeURIComponent(params[1]);
    var row = records().filter(function (r) { return String(r.dbId) === want || String(r.id) === want; })[0];
    var back = '<div class="actions"><a class="btn btn-ghost" href="#/incidents/all">' + icon('i-back') + 'All incidents</a></div>';
    if (!row) {
      return { title: 'Record not found',
        html: '<div class="page-head"><div><p class="eyebrow">Security incident report</p>' +
          '<h1>Record not found</h1></div>' + back + '</div>', actions: '' };
    }
    var t = typeOf(row.type) || {};
    var cat = [row.category_name, row.sub_name].filter(Boolean).join(' · ');
    function line(k, v) {
      return '<tr><th scope="row">' + esc(k) + '</th><td>' + v + '</td></tr>';
    }
    var envelope = '<section class="card"><div class="card-head"><div><h2>Record</h2></div>' +
        '<div class="right">' + statusChip(row.status) + '</div></div>' +
      '<div class="card-body"><div class="table-wrap"><table class="data"><tbody>' +
        line('Reference', '<span class="mono">' + esc(row.id) + '</span>') +
        line('Type', esc(t.name || row.type || '')) +
        line('Category', esc(cat || '—')) +
        line('Zone', xref('zone', row.location_id, row.location)) +
        line('Occurred', esc(row.occurred_at ? fmtStamp(row.occurred_at) : '—')) +
        line('Reported', esc(row.created_at ? fmtStamp(row.created_at) : '—')) +
        line('Total value', esc(row.total_value != null && row.total_value !== '' ? row.total_value : '—')) +
      '</tbody></table></div></div></section>';
    return {
      title: 'Incident record · ' + row.id,
      html: '<div class="page-head"><div><p class="eyebrow">Security incident report</p>' +
          '<h1>' + esc(row.id) + '</h1></div>' +
          '<div class="actions">' +
            (canEditIncident() ? '<a class="btn btn-accent" href="#/incidents/edit/' + esc(row.dbId) + '">Edit</a>' : '') +
            '<a class="btn btn-ghost" href="#/reports/individual" data-action="open-report" data-ref="' + esc(row.id) + '">Report</a>' +
            '<button class="btn btn-ghost" data-action="print">Print</button>' +
          '</div></div>' +
        envelope +
        '<section class="card"><div class="card-head"><div><h2>Details</h2></div></div>' +
          '<div class="card-body">' + detailBlock(row) + '</div></section>',
      actions: ''
    };
  }

  function viewAllIncidents() {
    var rows = records();
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Security incident report</p>' +
        '<h1>All incidents</h1>' +
        '<p class="lede" hidden>Every incident, newest first: status, incident code and title. A deputy sees the reports he made; the Security Manager sees all of them.</p>' +
      '</div><div class="actions"><a class="btn btn-ghost" href="#/incidents">' + icon('i-back') + 'All forms</a></div></div>';

    if (!rows.length) {
      return { title: 'All incidents',
        html: head + emptyState('No incidents yet',
          'A report you save without submitting waits here as a draft, visible to you and to the Security Manager. Nothing has been written yet.', 'i-report'),
        actions: '' };
    }

    /* The manager's queue: what the team has submitted and he has not closed. */
    var sess = AUTH.session();
    var waiting = rows.filter(function (r) { return r.status === 'submitted' || r.status === 'in_review'; });
    var queue = (sess && sess.role === 'security_manager' && waiting.length)
      ? '<section class="card"><div class="card-head"><div><h2>Waiting on you</h2>' +
          '<div class="sub">' + waiting.length + (waiting.length === 1 ? ' report is' : ' reports are') +
          ' submitted and not closed yet</div></div>' +
          '<div class="right"><span class="chip info">Security Manager</span></div></div>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Incident code</th><th>Incident title</th><th>Submitted</th><th></th></tr></thead><tbody>' +
        waiting.map(function (r) {
          return '<tr><td class="mono"><a href="#/incidents/record/' + esc(r.dbId) + '">' + esc(r.id) + '</a></td><td>' + esc(r.title || 'Untitled incident') + '</td>' +
            '<td class="muted">' + esc(fmtDate(r.created_at)) + '</td>' +
            '<td class="right"><a class="btn btn-sm btn-ghost" href="#/incidents/edit/' + esc(r.dbId) + '">Edit</a> ' +
            '<button class="btn btn-sm btn-accent" data-action="incident-close" data-id="' + esc(r.dbId) + '">Close it</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="small muted" hidden>Closing a report marks it reviewed. Only the Security Manager closes a report.</span></div></section>'
      : '';

    /* Drafts: written, not sent. The author sees his own, the Security Manager
       sees every draft, and nothing here counts as submitted. */
    var drafts = rows.filter(function (r) { return r.status === 'draft'; });
    var canSubmit = sess && ['deputy_security_manager', 'security_manager', 'administrator'].indexOf(sess.role) >= 0;
    var canClose = sess && sess.role === 'security_manager';
    var draftBlock = drafts.length
      ? '<section class="card"><div class="card-head"><div><h2>Drafts</h2>' +
          '<div class="sub">' + drafts.length + (drafts.length === 1 ? ' report is' : ' reports are') +
          ' written and not sent yet</div></div>' +
          '<div class="right"><span class="chip">Not in the queue</span></div></div>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Incident code</th><th>Incident title</th><th>Last saved</th><th></th></tr></thead><tbody>' +
        drafts.map(function (r) {
          return '<tr><td class="mono"><a href="#/incidents/record/' + esc(r.dbId) + '">' + esc(r.id) + '</a></td><td>' + esc(r.title || 'Untitled incident') + '</td>' +
            '<td class="muted">' + esc(fmtDate(r.created_at)) + '</td>' +
            '<td class="right"><a class="btn btn-sm btn-accent" href="#/incidents/edit/' + esc(r.dbId) + '">Edit</a> ' +
            (canSubmit ? '<button class="btn btn-sm btn-accent" data-action="incident-submit" data-id="' + esc(r.dbId) + '">Submit for review</button>' : '') +
            (canClose ? ' <button class="btn btn-sm" data-action="incident-close" data-id="' + esc(r.dbId) + '">Close it</button>' : '') +
            '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="small muted" hidden>A draft is visible to the person who wrote it and to the Security Manager, and it reaches the review queue only when it is submitted.</span></div></section>'
      : '';

    /* The register itself is read a page at a time, from the database, with
       the search and the year done there too: a year of incidents is not
       loaded into the browser. Closed reports live in the archive below, so
       they never slow the working list. */
    window.setTimeout(loadIncidentPages, 0);
    return { title: 'All incidents',
      html: head + draftBlock + queue +
        '<section class="card"><div class="card-head"><div><h2>Incidents</h2>' +
          '<div class="sub" hidden>Open work, newest first · read from the database a page at a time</div></div>' +
          '<div class="right">' + yearPicker('inc-year') + '</div></div>' +
        '<div class="card-body" id="inc-live"><p class="muted">Reading the register…</p></div></section>' +
        '<section class="card"><div class="card-head"><div><h2>Closed reports</h2>' +
          '<div class="sub" hidden>The archive: readable, never on the working list</div></div></div>' +
        '<div class="card-body" id="inc-archive"><p class="muted">Reading the archive…</p></div></section>',
      actions: '' };
  }

  /* --------------------------------------------------- the paged registers */
  var INC_OPEN = null, INC_CLOSED = null, INC_YEAR = '';

  function yearPicker(id) {
    var now = Number(CLOCK().today().slice(0, 4));
    var out = ['<select class="inp" id="' + id + '" aria-label="Year" style="max-width:160px">' +
      '<option value="">Every year</option>'];
    for (var y = now; y >= now - 5; y--) out.push('<option value="' + y + '">' + y + '</option>');
    out.push('</select>');
    return out.join('');
  }

  function incFilters(st) {
    var f = st.archive ? 'status=eq.closed' : 'status=neq.closed';
    if (INC_YEAR) f += '&reported_at=gte.' + INC_YEAR + '-01-01&reported_at=lt.' + (Number(INC_YEAR) + 1) + '-01-01';
    return f;
  }

  function incState(archive) {
    if (archive) {
      if (!INC_CLOSED) INC_CLOSED = window.SMAO_PAGED.state({
        table: 'incidents', select: 'id,reference,type,status,summary,reported_at,category_name,sub_name,location,location_id,is_sample',
        order: 'reported_at.desc', search: ['reference', 'summary', 'sub_name', 'category_name'],
        dateCol: 'reported_at', dateLabel: 'Reported', key: 'inc-arch'
      });
      INC_CLOSED.archive = true;
      return INC_CLOSED;
    }
    if (!INC_OPEN) INC_OPEN = window.SMAO_PAGED.state({
      table: 'incidents', select: 'id,reference,type,status,summary,reported_at,category_name,sub_name,location,location_id,is_sample',
      order: 'reported_at.desc', search: ['reference', 'summary', 'sub_name', 'category_name'],
      dateCol: 'reported_at', dateLabel: 'Reported', key: 'inc-live'
    });
    return INC_OPEN;
  }

  function incidentTable(st) {
    if (st.error) return '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>';
    if (!st.rows.length) return '<p class="muted">Nothing in this list' + (INC_YEAR ? ' for ' + esc(INC_YEAR) : '') + '.</p>';
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Status</th><th>Incident code</th><th>Category</th><th>Zone</th><th>Incident title</th><th>Reported</th><th></th>' +
      '</tr></thead><tbody>' +
      st.rows.map(function (r) {
        return '<tr><td>' + statusChip(r.status) + (r.is_sample ? ' <span class="chip pending">Sample</span>' : '') + '</td>' +
          '<td class="mono"><a href="#/incidents/record/' + esc(r.id) + '">' + esc(r.reference) + '</a></td>' +
          '<td class="muted">' + esc([r.category_name, r.sub_name].filter(Boolean).join(' · ') || (typeOf(r.type) || {}).name || r.type) + '</td>' +
          '<td>' + xref('zone', r.location_id, r.location) + '</td>' +
          '<td>' + esc(r.summary || 'Untitled incident') + '</td>' +
          '<td class="muted">' + esc(fmtStamp(r.reported_at)) + '</td>' +
          '<td class="right">' + (canEditIncident()
            ? '<a class="btn btn-sm btn-ghost" href="#/incidents/edit/' + esc(r.id) + '">Edit</a>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function paintIncidentList(archive) {
    var st = incState(archive);
    st.filters = incFilters(st);
    var box = document.getElementById(archive ? 'inc-archive' : 'inc-live');
    if (!box) return Promise.resolve();
    box.innerHTML = '<p class="muted">Reading the register…</p>';
    return window.SMAO_PAGED.fetch(st).then(function () {
      box.innerHTML = window.SMAO_PAGED.controls(st, {
        label: archive ? 'closed reports' : 'incidents',
        placeholder: 'Search code or title, every year'
      }) + incidentTable(st);
      window.SMAO_PAGED.wire(box, st, function () { paintIncidentList(archive); });
    });
  }

  function loadIncidentPages() {
    if (!window.SMAO_PAGED) return;
    window.SMAO_PAGED.css();
    var y = document.getElementById('inc-year');
    if (y) {
      y.value = INC_YEAR;
      y.addEventListener('change', function () {
        INC_YEAR = y.value;
        if (INC_OPEN) { INC_OPEN.page = 0; }
        if (INC_CLOSED) { INC_CLOSED.page = 0; }
        paintIncidentList(false);
        paintIncidentList(true);
      });
    }
    paintIncidentList(false);
    paintIncidentList(true);
  }

  /* ------------------------------------------------------------ dashboard */

  /* Permissions of one type, counted from the register in the database. The
     serial counter is read from the same place, so a number that was taken and
     later deleted still shows in the counter but not in the count. */
  function permTypeRow(p) {
    var list = DB.perms.filter(function (r) { return r.prefix === p.prefix || r.kind === p.id; });
    var last = 0;
    list.forEach(function (r) { if (r.serial > last) last = r.serial; });
    var counter = (typeof DB.serials[p.prefix] === 'number') ? DB.serials[p.prefix] : last;
    return { p: p, count: list.length, counter: counter, last: counter ? permCode(p.prefix, counter) : '—' };
  }

  /* Today's attendance, counted from the same sheet the Attendance section
     draws, so the two can never disagree. */
  function attendanceToday() {
    var hr = window.SMAO_HR;
    var db = window.SMAO && window.SMAO.db;
    if (!hr || !hr.codes) return null;
    /* Today means today on the site's clock, Africa/Cairo: the sheet may be
       showing another year, but "marked today" must follow the calendar. */
    var stamp = CLOCK().today();
    var counts = {};
    hr.codes.forEach(function (c) { counts[c.code] = 0; });
    /* Only what is written in the database for today counts. Nothing is
       generated here: a day nobody has marked is a day of zeros. */
    var att = (db && db.att) || {};
    Object.keys(att).forEach(function (k) {
      if (k.slice(-stamp.length) !== stamp) return;
      var code = att[k];
      if (code && counts[code] !== undefined) counts[code] += 1;
    });
    var staff = (db && db.people) ? db.people : (hr.staff || []);
    var onRoll = staff.filter(function (p) { return (p.status || 'active') !== 'resigned'; }).length;
    return {
      counts: counts,
      onRoll: onRoll,
      marked: Object.keys(att).filter(function (k) { return k.slice(-stamp.length) === stamp; }).length,
      label: fmtDate(stamp)
    };
  }

  /* One block per sector: a heading, where the figures come from, the way into
     the section, and a short table or a strip of counts. */
  function dashCard(o) {
    var links = (o.links || []).map(function (l) {
      return '<a class="btn btn-sm btn-ghost" href="' + l[1] + '">' + esc(l[0]) + '</a>';
    }).join(' ');
    /* The card description (o.sub) is kept in the data but never printed:
       no explanatory line under a card title. */
    return '<section class="card"><div class="card-head"><div><h2>' + esc(o.title) + '</h2></div>' +
      '<div class="right">' + (o.chip || '') + links + '</div></div>' +
      '<div class="card-body">' + o.body + '</div></section>';
  }

  function dashStrip(cells) {
    return '<div class="k-counts" style="grid-template-columns:repeat(auto-fit,minmax(84px,1fr))">' +
      cells.map(function (c) {
        return '<div class="k-count"><span class="k-num">' + c[1] + '</span>' +
          '<span class="k-lbl">' + esc(c[0]) + '</span></div>';
      }).join('') + '</div>';
  }

  function dashTable(head, rows) {
    return '<div class="table-wrap"><table class="data"><thead><tr>' + head + '</tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function viewDashboard() {
    var rows = records();
    var s = computeStats(rows);

    /* Security permissions: the serial counter is how many were printed. */
    var permRows = Object.keys(PERMS).map(function (k) { return permTypeRow(PERMS[k]); });
    var permIssued = permRows.reduce(function (a, r) { return a + r.count; }, 0);

    /* Manpower. The register in the database wins; the sample sheet is only
       there for the day before the first real person is added, so the figure
       here matches the Manpower screen instead of the sample list. */
    var hr = window.SMAO_HR || {};
    var livePeople = (window.SMAO && window.SMAO.db && window.SMAO.db.people) || [];
    /* The live register wins even when it is empty: a sample list of eighty
       people on the dashboard of an empty register is a made-up figure. */
    var staffLive = !!(window.SMAO && window.SMAO.db && window.SMAO.db.people);
    var staff = staffLive
      ? livePeople.map(function (r) { return { resigned: r.resigned_on || null }; })
      : (hr.staff || []);
    var staffActive = staff.filter(function (p) { return !p.resigned; }).length;

    /* Keys: every figure is summed from the register, none is typed. The live
       register wins; the built-in examples are only used while there is no
       database behind the page at all. */
    var dbKeys = (window.SMAO && window.SMAO.db && window.SMAO.db.keys) ? window.SMAO.db.keys : null;
    var keyReg = dbKeys ? dbKeys.map(function (r) {
      return { total: r.total || 0, delivered: r.delivered || 0, lost: r.lost || 0, broken: r.broken || 0 };
    }) : ((window.SMAO_KEYS && window.SMAO_KEYS.records) ? window.SMAO_KEYS.records : []);
    var kTotal = 0, kDeliv = 0, kLost = 0, kBroken = 0, kStock = 0;
    keyReg.forEach(function (r) {
      kTotal += r.total || 0; kDeliv += r.delivered || 0; kLost += r.lost || 0; kBroken += r.broken || 0;
      kStock += (window.SMAO_KEYS && window.SMAO_KEYS.stockOf) ? window.SMAO_KEYS.stockOf(r) : 0;
    });

    /* Zones, risk, accounts */
    var siteList = locations();
    var sitesActive = siteList.filter(function (l) { return l.active; }).length;
    var risk = riskSet();
    var riskHC = risk.rows.filter(function (r) {
      var id = riskBand(riskScore(r)).id;
      return (id === 'high' || id === 'critical') && r.status !== 'Closed';
    }).length;
    var roleCount = {};
    ACCOUNTS.forEach(function (a) {
      var l = ROLE_LABEL[a.role] || a.role;
      roleCount[l] = (roleCount[l] || 0) + 1;
    });

    var att = attendanceToday();
    var browserChip = '<span class="chip ok">From the database</span>';
    var builtChip = '<span class="chip">Built-in register</span>';

    /* ---- the sectors ---- */

    var incRows = INCIDENT_TYPES.map(function (t) {
      var list = rows.filter(function (r) { return r.type === t.id; });
      var pending = list.filter(function (r) { return r.status === 'pending'; }).length;
      return '<tr><td>' + typeTag(t.id) + '</td><td class="num">' + list.length + '</td>' +
        '<td class="num">' + pending + '</td><td class="num">' + (list.length - pending) + '</td></tr>';
    }).join('') +
      '<tr><td><strong>All incidents</strong></td><td class="num"><strong>' + s.total + '</strong></td>' +
      '<td class="num"><strong>' + s.byStatus.pending + '</strong></td>' +
      '<td class="num"><strong>' + s.byStatus.closed + '</strong></td></tr>';

    var incCard = dashCard({
      title: 'Security incident report',
      sub: INCIDENT_TYPES.length + ' incident forms · saved to the database',
      chip: previewOn ? '<span class="chip sample"><span class="dot"></span>Sample data</span>' : browserChip,
      links: [['All incidents', '#/incidents/all'], ['Forms', '#/incidents']],
      body: dashTable('<th>Incident type</th><th class="num">Records</th><th class="num">Pending</th><th class="num">Closed</th>', incRows)
    });

    var permCard = dashCard({
      title: 'Security permissions',
      sub: permIssued + (permIssued === 1 ? ' permission' : ' permissions') + ' issued · ' +
        permRows.length + ' types, each with its own serial',
      chip: browserChip,
      links: [['Sector', '#/permissions']],
      body: dashStrip([['All types', permIssued]].concat(permRows.map(function (r) { return [r.p.prefix, r.count]; }))) +
        dashTable('<th>Permission</th><th class="num">Count</th><th class="num">Last serial</th>',
          permRows.map(function (r) {
            return '<tr><td><a href="#/permissions/' + r.p.id + '">' + esc(r.p.title) + '</a></td>' +
              '<td class="num">' + r.count + '</td><td class="num mono">' + esc(r.last) + '</td></tr>';
          }).join('')) +
        '<p class="small muted" style="margin:10px 0 0">' +
          'Count is the permissions of that type in the register. Last serial is that type\'s own running number: ' +
          'a number that was issued and later deleted is never reused, so the serial can sit ahead of the count.</p>'
    });

    var manCard = dashCard({
      title: 'Project staff management',
      sub: 'The people on the register',
      chip: builtChip,
      links: [['Open', '#/manpower']],
      body: dashStrip([['People', staff.length], ['Active', staffActive],
          ['Archived', staff.length - staffActive]])
    });

    /* Turnover: the same figures the manpower box and the report use. */
    var tSeries = (hr.turnoverSeries ? hr.turnoverSeries(12) : []);
    var tNow = hr.turnover ? hr.turnover() : { label: '', left: 0, avg: 0, rate: 0 };
    var tOne = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };
    var tMax = Math.max.apply(null, tSeries.map(function (r) { return r.rate; }).concat([1]));
    var tBars = tSeries.map(function (r) {
      var h = Math.max(2, Math.round((r.rate / tMax) * 46));
      return '<div class="tv-col" title="' + esc(r.label) + ': ' + tOne(r.rate) + '%">' +
        '<div class="tv-bar' + (r.left ? '' : ' is-zero') + '" style="height:' + h + 'px"></div>' +
        '<div class="tv-m">' + esc(r.label.slice(0, 3)) + '</div></div>';
    }).join('');
    var turnoverCard = dashCard({
      title: 'Monthly turnover',
      sub: tNow.left
        ? tNow.label + ' · ' + tNow.left + (tNow.left === 1 ? ' resignation' : ' resignations') +
          ' against an average headcount of ' + tNow.avg.toFixed(1)
        : tNow.label + ' · nobody resigned, so the rate is 0.0%',
      chip: builtChip,
      links: [['Report', '#/reports/turnover'], ['Project staff management', '#/manpower']],
      body: dashStrip([['This month', tOne(tNow.rate) + '%'], ['Resigned', tNow.left], ['Average headcount', tNow.avg.toFixed(1)]]) +
        '<div class="tv-chart">' + tBars + '</div>' +
        '<p class="small muted" style="margin:8px 0 0">Resigned in the month ÷ average headcount × 100. ' +
        'Month by month, last twelve.</p>'
    });

    var attCard = dashCard({
      title: 'Attendance',
      sub: att ? 'Counted for ' + esc(att.label) : 'The sheet did not load',
      chip: browserChip,
      links: [['Open', '#/attendance']],
      body: att
        ? dashStrip(hr.codes.map(function (c) { return [c.code + ' ' + c.label, att.counts[c.code] || 0]; })) +
          '<p class="small muted" style="margin:10px 0 0">' + (att.marked
            ? att.marked + ' of ' + att.onRoll + ' on roll marked so far today.'
            : 'Nothing is marked for today yet.') + '</p>'
        : '<p class="small muted">The attendance sheet could not load.</p>'
    });

    var keyCard = dashCard({
      title: 'Keys Management',
      sub: 'The key register',
      chip: builtChip,
      links: [['Open', '#/keys']],
      body: dashStrip([['Records', keyReg.length], ['Total keys', kTotal], ['Delivered', kDeliv],
          ['Lost', kLost], ['Broken', kBroken], ['In stock', kStock]]) +
        '<p class="small muted" style="margin:10px 0 0" hidden>Stock is what is left once the delivered, lost and broken keys come off the total.</p>'
    });

    var siteCard = dashCard({
      title: 'Zones',
      sub: 'The buildings and properties the workspace covers',
      chip: builtChip,
      links: [['Open', '#/locations']],
      body: dashStrip([['Active zones', sitesActive], ['Retired', siteList.length - sitesActive]]) +
        '<p class="small muted" style="margin:10px 0 0" hidden>A retired zone stays on old records and leaves the dropdowns.</p>'
    });

    var riskCard = dashCard({
      title: 'Risk register',
      sub: risk.rows.length + (risk.rows.length === 1 ? ' risk' : ' risks') + ' scored on the 5 by 5 matrix',
      chip: risk.example ? '<span class="chip">Example register</span>' : '<span class="chip ok">Live</span>',
      links: [['Register', '#/risk'], ['Dashboard', '#/risk/dashboard']],
      body: dashStrip([['Risks', risk.rows.length], ['High and critical open', riskHC]])
    });

    var accCard = dashCard({
      title: 'Users & accounts',
      sub: 'Who signs in, and as what',
      chip: builtChip,
      links: [['Open', '#/users']],
      body: dashTable('<th>Role</th><th class="num">Accounts</th>',
        Object.keys(roleCount).map(function (r) {
          return '<tr><td>' + esc(r) + '</td><td class="num">' + roleCount[r] + '</td></tr>';
        }).join('') +
        '<tr><td><strong>All accounts</strong></td><td class="num"><strong>' + ACCOUNTS.length + '</strong></td></tr>')
    });

    /* ---- incidents over time, and the newest records ---- */

    var maxType = Math.max(1, s.byType.theft, s.byType.sabotage, s.byType.fire);
    var maxMonth = Math.max(1, Math.max.apply(null, s.months.map(function (m) { return m.count; })));

    var typeBars = INCIDENT_TYPES.filter(function (t) { return s.byType[t.id] !== undefined; }).map(function (t) {
      var v = s.byType[t.id] || 0;
      return '<div class="hbar"><div class="hb-top"><span class="t-type t-' + t.cls + '">' +
        '<span class="swatch"></span>' + esc(t.name) + '</span>' +
        '<span class="val">' + v + '</span></div>' +
        '<div class="track"><span style="width:' + Math.round(v / maxType * 100) + '%;background:var(--' + t.cls + ')"></span></div></div>';
    }).join('');

    var cols = s.months.map(function (m) {
      var h = Math.round(m.count / maxMonth * 100);
      return '<div class="col" title="' + esc(m.label) + ': ' + m.count + '">' +
        '<div class="bar' + (m.count ? ' has' : '') + '" style="height:' + Math.max(3, h) + '%"></div></div>';
    }).join('');
    var colLabels = s.months.map(function (m) {
      return '<span>' + esc(m.label.charAt(0)) + '</span>';
    }).join('');

    var donut = donutChart([
      { label: 'Pending', value: s.byStatus.pending, color: '#a16207' },
      { label: 'Closed', value: s.byStatus.closed, color: '#0f766e' }
    ], s.total);

    var recent = rows.slice(0, 8);
    var recentTable = recent.length
      ? '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Type</th><th>Status</th><th class="num">Recorded</th></tr></thead><tbody>' +
        recent.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="num muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'The counts above are worked out from the records themselves. They stay at zero until incidents are recorded.');

    return {
      title: 'Dashboard',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Overview</p>' +
          '<h1>General dashboard</h1>' +
          '<p class="lede" hidden>Every sector in one screen: what each one holds and where it stands. Each block opens its own section.</p>' +
          '<div class="demo-note small muted"><strong>What these figures are.</strong> ' +
            'Every figure here is counted from the database and shared by everyone signed in: a record saved on one device shows on every other, ' +
            'and a count moves the moment a record is added, edited or deleted. Permission counts are split by type, and each type keeps its own running serial.</div>' +
        '</div><div class="actions">' + previewChip() + previewToggle() +
          '<a class="btn" href="#/reports/statistical">' + icon('i-chart') + 'Statistical report</a></div></div>' +

        '<div id="dash-charts"></div>' +
        '<div class="kpis">' +
          kpi('Incidents recorded', s.total, s.byStatus.pending + ' pending · ' + s.byStatus.closed + ' closed',
              s.total ? Math.round(s.byStatus.closed / s.total * 100) : 0) +
          kpi('Permissions issued', permIssued, permRows.length + ' types · counted from the database', 100) +
          kpi('People on site', staff.length, staffActive + ' active · ' + (staff.length - staffActive) + ' archived',
              staff.length ? Math.round(staffActive / staff.length * 100) : 0) +
          kpi('Keys in stock', kStock, kTotal ? kTotal + ' keys in the register' : 'No key records yet', kTotal ? Math.round(kStock / kTotal * 100) : 0) +
        '</div>' +

        '<div class="tiles">' + incCard + permCard + manCard + turnoverCard + attCard + keyCard + siteCard + riskCard + accCard + '</div>' +

        '<div class="charts">' +
          '<section class="chart-card"><h3>Incidents by type</h3><div class="hint">All records</div>' +
            '<div class="hbars">' + typeBars + '</div></section>' +
          '<section class="chart-card"><h3>Incidents by month</h3><div class="hint">Last 12 months</div>' +
            '<div class="cols">' + cols + '</div>' +
            '<div class="col-labels">' + colLabels + '</div></section>' +
          '<section class="chart-card"><h3>Status</h3><div class="hint">All records</div>' + donut + '</section>' +
        '</div>' +

        '<section class="card">' +
          '<div class="card-head"><div><h2>Recent incidents</h2></div>' +
            '<div class="right"><a class="btn btn-sm" href="#/incidents/all">All incidents</a></div></div>' +
          recentTable +
        '</section>',
      actions: ''
    };
  }

  function kpi(label, value, sub, pct) {
    return '<div class="kpi"><div class="k-label">' + esc(label) + '</div>' +
      '<div class="k-value">' + value + '</div>' +
      '<div class="k-sub">' + esc(sub) + '</div>' +
      '<div class="k-bar"><span style="width:' + Math.max(0, Math.min(100, pct)) + '%"></span></div></div>';
  }

  function donutChart(items, total) {
    var R = 46, C = 2 * Math.PI * R;
    var offset = 0;
    var segs = items.map(function (it) {
      var frac = total ? it.value / total : 0;
      var len = frac * C;
      var seg = '<circle cx="56" cy="56" r="' + R + '" fill="none" stroke="' + it.color +
        '" stroke-width="14" stroke-dasharray="' + len + ' ' + (C - len) +
        '" stroke-dashoffset="' + (-offset) + '"></circle>';
      offset += len;
      return seg;
    }).join('');
    if (!total) {
      segs = '<circle cx="56" cy="56" r="' + R + '" fill="none" stroke="#eef2f7" stroke-width="14"></circle>';
    }
    var legend = items.map(function (it) {
      return '<div class="li"><span class="sw" style="background:' + it.color + '"></span>' +
        '<span class="nm">' + esc(it.label) + '</span><span class="vv">' + it.value + '</span></div>';
    }).join('');
    return '<div class="donut-wrap"><div class="donut"><svg viewBox="0 0 112 112">' + segs + '</svg>' +
      '<div class="center"><div><b>' + total + '</b><small>Total</small></div></div></div>' +
      '<div class="legend">' + legend + '</div></div>';
  }

  /* ------------------------------------------------------ individual report */

  var selectedRef = null;
  var reportFilterType = 'all';
  var statPeriod = 'all';

  function viewIndividual() {
    var rows = records();
    if (reportFilterType !== 'all') rows = rows.filter(function (r) { return r.type === reportFilterType; });
    var selected = rows.filter(function (r) { return r.id === selectedRef; })[0] || rows[0] || null;
    if (selected) selectedRef = selected.id;

    var options = rows.length
      ? rows.map(function (r) {
          return '<option value="' + esc(r.id) + '"' + (selected && r.id === selected.id ? ' selected' : '') + '>' +
            esc(r.id) + ' · ' + esc((typeOf(r.type) || {}).name || '') + ' · ' + fmtDate(r.created_at) + '</option>';
        }).join('')
      : '<option>No incidents recorded</option>';

    var sheet = reportSheet(selected, 'Incident report');

    return {
      title: 'Individual report',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Output</p>' +
          '<h1>Individual report</h1>' +
          '<p class="lede" hidden>One incident as a formal report. Print it or save it as a PDF from the print dialog.</p>' +
        '</div><div class="actions">' + previewChip() + previewToggle() + '</div></div>' +

        '<div class="report-toolbar no-print">' +
          '<label class="small muted" for="rec-select">Report</label>' +
          '<select class="select" id="rec-select"' + (rows.length ? '' : ' disabled') + '>' + options + '</select>' +
          '<select class="select" id="rec-type" style="min-width:170px">' +
            '<option value="all"' + (reportFilterType === 'all' ? ' selected' : '') + '>All incident types</option>' +
            INCIDENT_TYPES.map(function (t) {
              return '<option value="' + t.id + '"' + (reportFilterType === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>';
            }).join('') +
          '</select>' +
          '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
        '</div>' +
        /* The two download buttons used to hand out a fixed sample file
           (THF-2026-0007) whatever record was selected. A file that carries
           somebody else's record is worse than no file, so they are out until
           a real export is built from the selected record. Print / Save as PDF
           prints the record on screen, which is correct. */
        sheet,
      actions: ''
    };
  }

  /* The officer's narrative, kept in memory while the form is open so the
     individual report can print it in full. Nothing is stored. */
  var lastNarrative = '';

  function narrativeBlock(rec) {
    var text = (rec && rec.narrative) ? rec.narrative : lastNarrative;
    text = String(text || '').trim();
    if (!text) {
      return '<div class="sheet-placeholder">The officer narrative prints here, in full, exactly as it was written.</div>';
    }
    var paras = text.split(/\n\s*\n/).map(function (p) {
      return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
    return '<div class="narrative">' + paras + '</div>';
  }

  /* The detail of a saved report is printed from its own template: every field
     that carries a value, under its section heading. Nothing is typed twice. */
  function detailBlock(rec) {
    var schema = withDocs(withPerson(FORM_SCHEMA[rec.type]));
    var data = rec.fields || {};
    if (!schema) {
      var keys = Object.keys(data).filter(function (k) { return data[k] !== '' && data[k] !== null; });
      if (!keys.length) return '<div class="sheet-placeholder">No detail was recorded with this report.</div>';
      return '<div class="table-wrap"><table class="data"><tbody>' + keys.map(function (k) {
        var v = data[k]; if (Array.isArray(v)) v = v.join(', ');
        return '<tr><th scope="row">' + esc(k.replace(/_/g, ' ')) + '</th><td>' + esc(v) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    var out = schema.map(function (sec) {
      var rows = sec.fields.filter(function (f) {
        if (f.type === 'auto' || f.type === 'files') return false;
        var v = data[f.id];
        return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length);
      }).map(function (f) {
        var v = data[f.id];
        if (Array.isArray(v)) v = v.join(', ');
        return '<tr><th scope="row">' + esc(f.label) + '</th><td>' + esc(v) + '</td></tr>';
      }).join('');
      if (!rows) return '';
      return '<h3 class="sheet-sec">' + esc(sec.title) + '</h3>' +
        '<div class="table-wrap"><table class="data"><tbody>' + rows + '</tbody></table></div>';
    }).join('');
    return out || '<div class="sheet-placeholder">No detail was recorded with this report.</div>';
  }

  function reportSheet(rec, docType) {
    var t = rec ? typeOf(rec.type) : null;
    var body = rec
      ? detailBlock(rec)
      : '<div class="sheet-placeholder">Select an incident to populate this report. The layout is shown with placeholder values.</div>' +
        '<div class="preview-flag"><span>Layout preview</span></div>';
    return '<article class="report-sheet">' +
      '<header class="sheet-head">' +
        '<span class="sheet-logo">' + icon('i-report') + '</span>' +
        '<div><div class="org">' + esc(CONFIG.organisation) + '</div>' +
          '<div class="sub">' + esc(docType) + '</div></div>' +
        '<div class="doc"><div class="t">Reference</div><div class="n">' + esc(rec ? rec.id : '—') + '</div></div>' +
      '</header>' +
      '<div class="sheet-body">' +
        '<h2>Incident</h2>' +
        '<div class="sheet-meta">' +
          sm('Reference', rec ? '<span class="mono">' + esc(rec.id) + '</span>' : '—') +
          sm('Incident type', t ? esc(t.name) : '—') +
          sm('Category', rec ? esc([rec.category_name, rec.sub_name].filter(Boolean).join(' · ') || '—') : '—') +
          sm('Status', rec ? esc((STATUS[rec.status] || {}).label || '—') : '—') +
          sm('Recorded', rec ? esc(fmtStamp(rec.created_at)) : '—') +
          sm('Report generated', esc(fmtStamp(new Date().toISOString()))) +
          sm('Prepared by', '—') +
        '</div>' +
        '<h2>Incident narrative</h2>' + narrativeBlock(rec) +
        '<h2>Incident detail</h2>' + body +
        '<div class="sign-block">' +
          '<div class="sg"><div class="line"></div><div class="cap">Prepared by (name and signature)</div></div>' +
          '<div class="sg"><div class="line"></div><div class="cap">Reviewed by (name and signature)</div></div>' +
          '<div class="sg"><div class="line"></div><div class="cap">Date</div></div>' +
        '</div>' +
      '</div>' +
      '<footer class="sheet-foot"><span>' + esc(CONFIG.appName) + ' · ' + esc(CONFIG.subName || '') + '</span>' +
        '<span>·</span><span>Generated ' + esc(fmtStamp(new Date().toISOString())) + '</span>' +
        '</footer>' +
      '<div class="sheet-rights">' + esc(CONFIG.rights || '') + '</div>' +
    '</article>';
  }

  function sm(label, value) {
    return '<div class="sm"><div class="l">' + esc(label) + '</div><div class="v">' + value + '</div></div>';
  }

  /* ----------------------------------------------------- statistical report */

  /* ------------------------------------------------- incident report tables */

  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  var monthPick = { year: '', month: '', open: false };

  /* The columns the client asked for, in his order. A record that does not
     carry a value shows a dash rather than a guess. */
  var REPORT_COLS = ['Reference', 'Type', 'Title', 'Date and time', 'Zone', 'Status',
    'Reported by', 'Investigating officer'];

  function reportHead() {
    return '<tr>' + REPORT_COLS.map(function (c, i) {
      return '<th' + (i === 3 ? ' class="num"' : '') + '>' + esc(c) + '</th>';
    }).join('') + '</tr>';
  }

  function reportRows(rows) {
    return rows.map(function (r) {
      var t = typeOf(r.type);
      return '<tr>' +
        '<td class="mono">' + esc(r.id) + '</td>' +
        '<td>' + (t ? typeTag(r.type) : '—') + '</td>' +
        '<td>' + esc(r.title || '—') + '</td>' +
        '<td class="num muted">' + esc(fmtStamp(r.created_at)) + '</td>' +
        '<td>' + esc(r.site || '—') + '</td>' +
        '<td>' + statusChip(r.status) + '</td>' +
        '<td>' + esc(r.reported_by_name || '—') + '</td>' +
        '<td>' + esc(r.officer || '—') + '</td>' +
      '</tr>';
    }).join('');
  }

  /* Totals are worked out from the rows themselves, never typed. */
  function reportTotals(rows) {
    var byType = INCIDENT_TYPES.map(function (t) {
      return { label: t.name, n: rows.filter(function (r) { return r.type === t.id; }).length };
    });
    var open = rows.filter(function (r) { return r.status !== 'closed'; }).length;
    var closed = rows.filter(function (r) { return r.status === 'closed'; }).length;
    var typeTable = '<table class="data"><thead><tr><th>Incident type</th><th class="num">Records</th></tr></thead><tbody>' +
      byType.map(function (b) {
        return '<tr><td>' + esc(b.label) + '</td><td class="num">' + b.n + '</td></tr>';
      }).join('') +
      '<tr><td><strong>All types</strong></td><td class="num"><strong>' + rows.length + '</strong></td></tr>' +
      '</tbody></table>';
    var statusTable = '<table class="data"><thead><tr><th>Status</th><th class="num">Records</th></tr></thead><tbody>' +
      '<tr><td>Pending</td><td class="num">' + rows.filter(function (r) { return r.status === 'pending'; }).length + '</td></tr>' +
      '<tr><td>Closed</td><td class="num">' + closed + '</td></tr>' +
      '<tr><td>Open (not closed)</td><td class="num">' + open + '</td></tr>' +
      '<tr><td><strong>All records</strong></td><td class="num"><strong>' + rows.length + '</strong></td></tr>' +
      '</tbody></table>';
    return '<div class="report-totals">' +
      '<div><h2>By incident type</h2>' + typeTable + '</div>' +
      '<div><h2>By status</h2>' + statusTable + '</div></div>';
  }

  function reportSheetHead(docLabel, refText) {
    return '<header class="sheet-head">' +
      '<span class="sheet-logo">' + icon('i-report') + '</span>' +
      '<div><div class="org">' + esc(CONFIG.organisation) + '</div>' +
        '<div class="sub">' + esc(docLabel) + '</div></div>' +
      '<div class="doc"><div class="t">Reference</div><div class="n">' + esc(refText) + '</div></div>' +
    '</header>';
  }

  function reportSheetFoot(extra) {
    return '<footer class="sheet-foot"><span>' + esc(CONFIG.appName) + ' · ' + esc(CONFIG.subName || '') + '</span>' +
      '<span>·</span><span>Generated ' + esc(fmtStamp(new Date().toISOString())) + '</span>' +
      (extra ? '<span class="pg">' + esc(extra) + '</span>' : '') + '</footer>' +
      '<div class="sheet-rights">' + esc(CONFIG.rights || '') + '</div>';
  }

  /* A Word file built from the same table, so the export can never disagree
     with what is on the screen. */
  function saveWordReport(title, bodyHtml, filename) {
    var css = '@page{size:A4;margin:16mm}body{font-family:Helvetica,Arial,sans-serif;font-size:10pt;color:#0f1a2b}' +
      'h1{font-size:15pt;margin:0 0 2pt}h2{font-size:10.5pt;margin:14pt 0 5pt}' +
      '.sub{font-size:8.5pt;color:#65758c;margin-bottom:10pt}' +
      'table{border-collapse:collapse;width:100%;margin-bottom:8pt}' +
      'th,td{border:1px solid #94a3b8;padding:3pt 5pt;font-size:8pt;text-align:left;vertical-align:top}' +
      'th{background:#eef2f7}.num{text-align:right}' +
      '.foot{margin-top:12pt;border-top:1px solid #cbd5e1;padding-top:4pt;font-size:7.5pt;color:#8b99ab}';
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" ' +
      'xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + css + '</style></head>' +
      '<body>' + bodyHtml + '</body></html>';
    saveBlob(new TextEncoder().encode(html), filename, 'application/msword');
  }

  function wordBody(title, subtitle, rows, withTotals) {
    var body = '<h1>' + esc(title) + '</h1><div class="sub">' + esc(subtitle) + '</div>' +
      '<table><thead>' + reportHead() + '</thead><tbody>' + reportRows(rows) + '</tbody></table>';
    if (withTotals) {
      body += '<h2>By incident type</h2><table><thead><tr><th>Incident type</th><th class="num">Records</th></tr></thead><tbody>' +
        INCIDENT_TYPES.map(function (t) {
          var n = rows.filter(function (r) { return r.type === t.id; }).length;
          return '<tr><td>' + esc(t.name) + '</td><td class="num">' + n + '</td></tr>';
        }).join('') +
        '<tr><td><strong>All types</strong></td><td class="num"><strong>' + rows.length + '</strong></td></tr></tbody></table>';
      body += '<h2>By status</h2><table><thead><tr><th>Status</th><th class="num">Records</th></tr></thead><tbody>' +
        '<tr><td>Pending</td><td class="num">' + rows.filter(function (r) { return r.status === 'pending'; }).length + '</td></tr>' +
        '<tr><td>Closed</td><td class="num">' + rows.filter(function (r) { return r.status === 'closed'; }).length + '</td></tr>' +
        '<tr><td>Open (not closed)</td><td class="num">' + rows.filter(function (r) { return r.status !== 'closed'; }).length + '</td></tr>' +
        '</tbody></table>';
    }
    body += '<div class="foot">' + esc(CONFIG.appName) + ' · ' + esc(CONFIG.subName || '') +
      ' · Generated ' + esc(fmtStamp(new Date().toISOString())) + '</div>';
    return body;
  }

  /* ------------------------------------------------- all incident reports */

  function viewAllIncidentReports() {
    var rows = records();
    var body = rows.length
      ? '<div class="table-wrap"><table class="data report-table"><thead>' + reportHead() + '</thead><tbody>' +
          reportRows(rows) + '</tbody></table></div>' + reportTotals(rows)
      : emptyState('No incidents yet',
          'The table fills itself from the records. Nothing has been recorded yet, so there is nothing to list.', 'i-report');

    return {
      title: 'All incident reports',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>All incident reports</h1>' +
          '<p class="lede">Every incident in the register, all types, newest first, with the totals underneath. ' +
          'The counts are worked out from the records themselves.</p></div>' +
          '<div class="actions">' + previewChip() +
            '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
            '<button class="btn" data-action="report-word" data-report="all">Word</button>' +
            previewToggle() + '</div></div>' +
        '<article class="report-sheet wide">' +
          reportSheetHead('All incident reports', rows.length + (rows.length === 1 ? ' record' : ' records')) +
          '<div class="sheet-body">' +
            (previewOn ? '<div class="preview-flag"><span>Sample data — not saved</span></div>' : '') +
            '<h2>Incidents</h2>' + body +
          '</div>' +
          reportSheetFoot(rows.length + ' records') +
        '</article>',
      actions: ''
    };
  }

  /* --------------------------------------------------- monthly incidents */

  function yearsWithRecords(rows) {
    var years = [];
    rows.forEach(function (r) {
      var d = new Date(r.created_at);
      if (isNaN(d)) return;
      var y = CLOCK().yearOf(d);
      if (y && years.indexOf(y) === -1) years.push(y);
    });
    if (!years.length) years.push(CLOCK().today().slice(0, 4));
    return years.sort().reverse();
  }

  function monthModal(rows) {
    if (!monthPick.open) return '';
    var years = yearsWithRecords(rows);
    var yearOpts = years.map(function (y) {
      return '<option value="' + y + '"' + (y === monthPick.year ? ' selected' : '') + '>' + y + '</option>';
    }).join('');
    var monthOpts = MONTH_NAMES.map(function (m, i) {
      var v = String(i + 1);
      return '<option value="' + v + '"' + (v === monthPick.month ? ' selected' : '') + '>' + m + '</option>';
    }).join('');
    return '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="month-title">' +
      '<div class="modal-card">' +
        '<h2 id="month-title">Choose the month</h2>' +
        '<p class="small muted" hidden>The report is only built after you confirm. Nothing is read before that.</p>' +
        '<div class="f-grid">' +
          '<div class="fld"><label class="f-lbl" for="month-year">Year</label>' +
            '<select class="inp" id="month-year">' + yearOpts + '</select></div>' +
          '<div class="fld"><label class="f-lbl" for="month-name">Month</label>' +
            '<select class="inp" id="month-name">' + monthOpts + '</select></div>' +
        '</div>' +
        '<div class="modal-foot">' +
          '<button class="btn btn-ghost" data-action="month-cancel">Cancel</button>' +
          '<button class="btn btn-primary" data-action="month-confirm">Run the report</button>' +
        '</div>' +
      '</div></div>';
  }

  /* Monthly turnover: one row per month, counted from the staff register. */
  function turnoverRows() {
    return (window.SMAO_HR && window.SMAO_HR.turnoverSeries) ? window.SMAO_HR.turnoverSeries(12) : [];
  }

  function viewTurnover() {
    var rows = turnoverRows();
    var totalLeft = rows.reduce(function (n, r) { return n + r.left; }, 0);
    var avgAll = rows.length ? rows.reduce(function (n, r) { return n + r.avg; }, 0) / rows.length : 0;
    var rateAll = avgAll > 0 ? (totalLeft / avgAll) * 100 : 0;
    var fmt = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };

    var table = '<table class="report-table"><thead><tr>' +
      '<th>Month</th><th class="num">Resigned</th><th class="num">Average headcount</th><th class="num">Turnover</th>' +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td><strong>' + esc(r.label) + '</strong></td>' +
          '<td class="num">' + r.left + '</td>' +
          '<td class="num">' + r.avg.toFixed(1) + '</td>' +
          '<td class="num">' + fmt(r.rate) + '%</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><td><strong>All twelve months</strong></td><td class="num"><strong>' + totalLeft + '</strong></td>' +
        '<td class="num"><strong>' + avgAll.toFixed(1) + '</strong></td><td class="num"><strong>' + fmt(rateAll) + '%</strong></td></tr></tfoot></table>';

    var note = totalLeft === 0
      ? '<p class="small muted" hidden>No resignations were recorded in these twelve months, so every rate reads 0.0%.</p>'
      : '';

    return {
      title: 'Monthly turnover',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Monthly turnover</h1>' +
        '</div><div class="actions">' +
          '<button class="btn" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
          '<button class="btn btn-ghost" data-action="turnover-word">Word</button></div></div>' +
        '<article class="report-sheet wide">' +
          reportSheetHead('Monthly turnover', rows.length + ' months') +
          '<div class="sheet-body">' +
            '<div class="sheet-sample">Sample data — not saved</div>' +
            '<h2 class="sheet-h">TURNOVER, MONTH BY MONTH</h2>' + table + note +
          '</div>' +
          reportSheetFoot('Staff register') +
        '</article>',
      actions: ''
    };
  }

  function viewMonthlyIncidents() {
    var all = records();
    var chosen = monthPick.year && monthPick.month;
    var monthIdx = chosen ? Number(monthPick.month) - 1 : -1;
    var monthLabel = chosen ? MONTH_NAMES[monthIdx] + ' ' + monthPick.year : '';
    var rows = chosen ? all.filter(function (r) {
      var d = new Date(r.created_at);
      return !isNaN(d) && CLOCK().monthKey(d) === monthPick.year + '-' + String(monthIdx + 1).padStart(2, '0');
    }) : [];

    var report = '';
    if (chosen) {
      report = '<article class="report-sheet wide">' +
        reportSheetHead('Monthly incidents · ' + monthLabel, rows.length + (rows.length === 1 ? ' record' : ' records')) +
        '<div class="sheet-body">' +
          (previewOn ? '<div class="preview-flag"><span>Sample data — not saved</span></div>' : '') +
          '<h2>Incidents in ' + esc(monthLabel) + '</h2>' +
          (rows.length
            ? '<div class="table-wrap"><table class="data report-table"><thead>' + reportHead() + '</thead><tbody>' +
                reportRows(rows) + '</tbody></table></div>' + reportTotals(rows)
            : emptyState('No incidents in ' + monthLabel,
                'Nothing was recorded in ' + monthLabel + '. Choose another month, or check that the records for that period are in.', 'i-report')) +
        '</div>' +
        reportSheetFoot(monthLabel) +
      '</article>';
    }

    return {
      title: 'Monthly incidents',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Monthly incidents</h1>' +
          '<p class="lede" hidden>One month at a time: pick the year and the month first, then confirm, and the report is built for that month only.</p></div>' +
          '<div class="actions">' + previewChip() +
            (chosen ? '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
              '<button class="btn" data-action="report-word" data-report="month">Word</button>' : '') +
            '<button class="btn' + (chosen ? ' btn-ghost' : ' btn-accent') + '" data-action="month-open">' +
              (chosen ? 'Change the month' : 'Choose the month') + '</button>' +
            previewToggle() + '</div></div>' +
        (chosen ? '' : '<section class="card"><div class="card-head"><div><h2>Nothing extracted yet</h2>' +
          '<div class="sub" hidden>The month is chosen first, in a dialog box</div></div></div>' +
          '<div class="card-body">' + emptyState('Choose a month to begin',
            'Pick the year and the month in the dialog box, then confirm. The report appears after that, for that month only.', 'i-chart') +
          '</div></section>') +
        report + monthModal(all),
      actions: ''
    };
  }

  function viewStatistical() {
    var all = records();
    var rows = all;
    if (statPeriod === '30d') {
      var cut = new Date(Date.now() - 30 * 864e5);
      rows = rows.filter(function (r) { return new Date(r.created_at) >= cut; });
    } else if (statPeriod === '12m') {
      var cut2 = new Date();
      cut2.setFullYear(cut2.getFullYear() - 1);
      rows = rows.filter(function (r) { return new Date(r.created_at) >= cut2; });
    }
    var s = computeStats(rows);
    var maxType = Math.max(1, s.byType.theft, s.byType.sabotage, s.byType.fire);
    var periodLabel = statPeriod === '30d' ? 'Last 30 days'
      : statPeriod === '12m' ? 'Last 12 months' : 'All records';

    var typeRows = INCIDENT_TYPES.map(function (t) {
      var v = s.byType[t.id] || 0;
      var pct = s.total ? Math.round(v / s.total * 100) : 0;
      return '<tr><td>' + esc(t.name) + '</td><td class="num">' + v + '</td>' +
        '<td class="num">' + pct + '%</td>' +
        '<td><div class="mini"><span style="width:' + Math.round(v / maxType * 100) + '%"></span></div></td></tr>';
    }).join('');

    var monthRows = s.months.slice().reverse().map(function (m) {
      return '<tr><td>' + esc(m.label) + '</td><td class="num">' + m.count + '</td></tr>';
    }).join('');

    var statusRows = Object.keys(STATUS).map(function (k) {
      var v = s.byStatus[k] || 0;
      var pct = s.total ? Math.round(v / s.total * 100) : 0;
      return '<tr><td>' + esc(STATUS[k].label) + '</td><td class="num">' + v + '</td><td class="num">' + pct + '%</td></tr>';
    }).join('');

    return {
      title: 'Statistical report',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Output</p>' +
          '<h1>Statistical report</h1>' +
          '<p class="lede" hidden>Aggregate figures for the selected period, ready to print or save as PDF.</p>' +
        '</div><div class="actions">' + previewChip() + previewToggle() + '</div></div>' +

        '<div class="report-toolbar no-print">' +
          '<label class="small muted" for="stat-period">Period</label>' +
          '<select class="select" id="stat-period" style="min-width:170px">' +
            '<option value="all"' + (statPeriod === 'all' ? ' selected' : '') + '>All records</option>' +
            '<option value="12m"' + (statPeriod === '12m' ? ' selected' : '') + '>Last 12 months</option>' +
            '<option value="30d"' + (statPeriod === '30d' ? ' selected' : '') + '>Last 30 days</option>' +
          '</select>' +
          '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
        '</div>' +

        '<article class="report-sheet">' +
          '<header class="sheet-head">' +
            '<span class="sheet-logo">' + icon('i-chart') + '</span>' +
            '<div><div class="org">' + esc(CONFIG.organisation) + '</div>' +
              '<div class="sub">Statistical report</div></div>' +
            '<div class="doc"><div class="t">Period</div><div class="n">' + esc(periodLabel) + '</div></div>' +
          '</header>' +
          '<div class="sheet-body">' +
            '<h2>Summary</h2>' +
            '<div class="sheet-meta">' +
              sm('Total incidents', String(s.total)) +
              sm('Open', String(s.total - (s.byStatus.closed || 0))) +
              sm('Closed', String(s.byStatus.closed || 0)) +
              sm('In review', String(s.byStatus.pending || 0)) +
              sm('This month', String(s.thisMonth)) +
              sm('Generated', esc(fmtStamp(new Date().toISOString()))) +
            '</div>' +
            '<h2>Breakdown by type</h2>' +
            '<table class="report"><thead><tr><th>Incident type</th><th class="num">Count</th>' +
              '<th class="num">Share</th><th style="width:120px">Distribution</th></tr></thead><tbody>' +
              typeRows +
              '<tr class="total"><td>Total</td><td class="num">' + s.total + '</td><td class="num">100%</td><td></td></tr>' +
            '</tbody></table>' +
            '<h2>Breakdown by status</h2>' +
            '<table class="report"><thead><tr><th>Status</th><th class="num">Count</th><th class="num">Share</th></tr></thead><tbody>' +
              statusRows + '</tbody></table>' +
            '<h2>Breakdown by month</h2>' +
            '<table class="report"><thead><tr><th>Month</th><th class="num">Incidents</th></tr></thead><tbody>' +
              monthRows + '</tbody></table>' +
          '</div>' +
          '<footer class="sheet-foot"><span>' + esc(CONFIG.appName) + '</span><span>·</span>' +
            '<span>Generated ' + esc(fmtStamp(new Date().toISOString())) + '</span>' +
            '</footer>' +
        '</article>',
      actions: ''
    };
  }

  /* ------------------------------------------------------------- bootstrap */

  document.addEventListener('input', function (e) {
    if (e.target.id === 'u-name') {
      var login = document.getElementById('u-login');
      var note = document.getElementById('u-login-note');
      var made = usernameFor(e.target.value);
      if (login && made) {
        login.value = made.charAt(0).toUpperCase() + made.slice(1);
        if (note) {
          note.textContent = usernameTaken(made, null)
            ? 'That username is already taken: ' + made + ' belongs to another account.'
            : 'Case does not matter: ' + made + ' and ' + made.toUpperCase() + ' are the same account.';
          note.className = 'f-hint' + (usernameTaken(made, null) ? ' u-taken' : '');
        }
      }
    }
  });

  /* Org chart controls: zoom the tree and print it on A3. */
  document.addEventListener('click', function (e) {
    var z = e.target.closest ? e.target.closest('[data-oc]') : null;
    if (!z) return;
    var what = z.getAttribute('data-oc');
    var box = document.getElementById('oc-zoom');
    if (!box) return;
    if (what === 'print') { window.print(); return; }
    var m = /scale\(([\d.]+)\)/.exec(box.style.transform || '');
    var cur = m ? parseFloat(m[1]) : 1;
    if (what === 'in') cur = Math.min(1.5, Math.round((cur + 0.1) * 100) / 100);
    if (what === 'out') cur = Math.max(0.4, Math.round((cur - 0.1) * 100) / 100);
    if (what === 'fit') {
      var wrap = box.parentNode;
      if (wrap) {
        cur = Math.min(1, (wrap.clientWidth - 28) / Math.max(1, box.scrollWidth));
        cur = Math.max(0.4, Math.round(cur * 100) / 100);
      }
    }
    box.style.transformOrigin = 'top left';
    box.style.transform = 'scale(' + cur + ')';
  });

  /* The one-screen incident flow: the main category, the subcategory, the form. */
  document.addEventListener('click', function (e) {
    var pick = e.target.closest ? e.target.closest('[data-inc-main],[data-inc-sub],[data-inc-clear]') : null;
    if (!pick) return;
    if (pick.getAttribute('data-inc-main')) {
      INCPICK.main = pick.getAttribute('data-inc-main');
      INCPICK.sub = '';
      route();
      return;
    }
    if (pick.getAttribute('data-inc-sub')) { INCPICK.sub = pick.getAttribute('data-inc-sub'); route(); return; }
    INCPICK.sub = '';
    route();
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (action === 'toggle-preview') { previewOn = !previewOn; route(); }
    if (action === 'open-report') {
      var wantRef = el.getAttribute('data-ref');
      if (wantRef) { selectedRef = wantRef; reportFilterType = 'all'; }
    }
    if (action === 'blank-pdf' || action === 'export-incident') { /* handled below */ }
    if (action === 'form-docx') {
      var ftype = el.getAttribute('data-type');
      var map = { fire: 'FIRE', sabotage: 'SABOTAGE', injury: 'INJURY', theft: 'THEFT', collision: 'COLLISION' };
      var goDoc = function () {
        var b64 = window['SMAO_EXPORT_DOCX_' + (map[ftype] || '')];
        if (b64) saveBlob(b64Bytes(b64), ftype + '-form.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      };
      if (window['SMAO_EXPORT_DOCX_' + (map[ftype] || '')]) goDoc();
      else loadScript('forms/docx-' + ftype + '-data.js', goDoc);
    }
    if (action === 'print') { window.print(); }
    if (action === 'report-word') {
      var which = el.getAttribute('data-report');
      var all = records();
      if (which === 'month' && monthPick.year && monthPick.month) {
        var mi = Number(monthPick.month) - 1;
        var mrows = all.filter(function (r) {
          var d = new Date(r.created_at);
          return !isNaN(d) && String(d.getFullYear()) === monthPick.year && d.getMonth() === mi;
        });
        var mlabel = MONTH_NAMES[mi] + ' ' + monthPick.year;
        saveWordReport('Monthly incidents · ' + mlabel,
          wordBody('Monthly incidents · ' + mlabel, mrows.length + (mrows.length === 1 ? ' record' : ' records'),
            mrows, true), 'monthly-incidents-' + monthPick.year + '-' + monthPick.month + '.doc');
      } else {
        saveWordReport('All incident reports',
          wordBody('All incident reports', all.length + (all.length === 1 ? ' record' : ' records'), all, true),
          'all-incident-reports.doc');
      }
    }
    if (action === 'turnover-word') {
      var trows = turnoverRows();
      var tLeft = trows.reduce(function (n, r) { return n + r.left; }, 0);
      var tAvg = trows.length ? trows.reduce(function (n, r) { return n + r.avg; }, 0) / trows.length : 0;
      var tRate = tAvg > 0 ? (tLeft / tAvg) * 100 : 0;
      var one = function (n) { return (Math.round(n * 10) / 10).toFixed(1); };
      saveWordReport('Monthly turnover',
        '<h1>Monthly turnover</h1><div class="sub">' + trows.length + ' months</div>' +
        '<table><thead><tr><th>Month</th><th class="num">Resigned</th><th class="num">Average headcount</th><th class="num">Turnover</th></tr></thead><tbody>' +
        trows.map(function (r) {
          return '<tr><td>' + esc(r.label) + '</td><td class="num">' + r.left + '</td><td class="num">' +
            r.avg.toFixed(1) + '</td><td class="num">' + one(r.rate) + '%</td></tr>';
        }).join('') +
        '<tr><td><strong>All twelve months</strong></td><td class="num"><strong>' + tLeft + '</strong></td><td class="num"><strong>' +
          tAvg.toFixed(1) + '</strong></td><td class="num"><strong>' + one(tRate) + '%</strong></td></tr></tbody></table>' +
        '',
        'monthly-turnover.doc');
    }
    if (action === 'month-open') { monthPick.open = true; route(); }
    if (action === 'month-cancel') { monthPick.open = false; route(); }
    if (action === 'month-confirm') {
      var yEl = document.getElementById('month-year'), mEl = document.getElementById('month-name');
      if (yEl) monthPick.year = yEl.value;
      if (mEl) monthPick.month = mEl.value;
      monthPick.open = false;
      route();
    }
    if (action === 'blank-pdf') { downloadBlankForm(el.getAttribute('data-type')); }
    if (action === 'perm-add-row') {
      var tb = document.getElementById('perm-rows');
      if (!tb) return;
      var n = tb.querySelectorAll('tr').length + 1;
      var docEl = document.getElementById('perm-doc');
      var key = docEl ? docEl.getAttribute('data-perm') : 'entry';
      tb.insertAdjacentHTML('beforeend', permRow(n, (PERMS[key] || PERMS.entry).cols));
      return;
    }
    if (action === 'perm-print') {
      var doc = document.getElementById('perm-doc');
      if (doc) {
        permTake(doc.getAttribute('data-prefix')).then(function () { window.print(); })
          .catch(function (err) { window.alert(err.message); });
        return;
      }
      window.print();
      return;
    }
    if (action === 'sign-in') {
      var u = (document.getElementById('li-user') || {}).value || '';
      var pw = ((document.getElementById('li-pass') || {}).value || '').trim();
      var err = document.getElementById('li-err');
      if (err) err.textContent = '';
      AUTH.signIn(u, pw).then(function (sess) {
        if (!sess) {
          if (err) err.textContent = 'Check your username and password';
          return;
        }
        if (sess.blocked) {
          if (err) err.textContent = 'This person is ' + sess.blocked + ' in the staff register, so their sign-in is closed. The Security Manager can restore it.';
          return;
        }
        location.replace('#/');
        route();
        /* The incidents and the permissions live in the database. */
        Promise.all([DB.load(), DB.loadCategories(), DB.loadIncidentCounts(), DB.loadPermissions(), DB.loadTitles(), DB.loadPeople(), DB.loadAttendance(), DB.loadKeys(), DB.loadLocations(), DB.loadRisks(), DB.loadSerials(), DB.loadRoster()])
      .then(function () { return loadAccountsFromDb(); }).then(function () { route(); });
      });
      return;
    }
    if (action === 'account-create') {
      var nameEl = document.getElementById('u-name'), loginEl = document.getElementById('u-login'),
          passEl = document.getElementById('u-pass'), roleEl = document.getElementById('u-role'),
          errEl = document.getElementById('u-err');
      var nm = nameEl ? nameEl.value.trim() : '';
      var login = (loginEl && loginEl.value.trim()) || usernameFor(nm);
      var pw = passEl ? passEl.value : '';
      var problems = [];
      if (!nm) problems.push('the full name');
      if (!login) problems.push('a username (the name gives it: H plus Ragab)');
      if (login && usernameTaken(login, null)) problems.push('a username that is not already taken (' + login + ' is)');
      var pr = passwordRule(pw);
      if (pr) problems.push('a password: ' + pr);
      if (!canManageAccounts(AUTH.session())) problems.push('the Security Manager to create the account');
      if (problems.length) {
        if (errEl) errEl.textContent = 'Still needed: ' + problems.join('; ') + '.';
        return;
      }
      var ticks = [];
      Array.prototype.forEach.call(document.querySelectorAll('[data-priv]'), function (c) { if (c.checked) ticks.push(c.getAttribute('data-priv')); });
      var newRole = roleEl ? roleEl.value : 'deputy_security_manager';
      if (CONFIG.db.mode !== 'supabase' || !CONFIG.db.writesEnabled) {
        ACCOUNTS.push({ id: 'acc-' + Date.now(), name: nm, username: login.toLowerCase(),
          role: newRole, privileges: ticks });
        route();
        return;
      }
      /* A real account: Supabase makes the sign-in, the profile row carries the
         name, the username and the role. The sign-up call does not touch this
         session, so the Security Manager stays signed in while he adds people. */
      var newEmail = login.toLowerCase() + '@' + ACCOUNT_DOMAIN;
      if (errEl) errEl.textContent = 'Creating the account…';
      window.fetch(CONFIG.db.supabaseUrl + '/auth/v1/signup', {
        method: 'POST',
        headers: { apikey: CONFIG.db.supabaseAnonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newEmail, password: pw, data: { full_name: nm } })
      }).then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) throw new Error(j.msg || j.error_description || j.message || ('The sign-in was refused (' + r.status + ')'));
          var uid = (j.user && j.user.id) || j.id;
          if (!uid) throw new Error('The sign-in was not created: ' + (j.msg || 'no user came back'));
          return AUTH.fresh().then(function (s2) {
            var h = DB.h(s2); h['Content-Type'] = 'application/json';
            /* The database writes a bare profile row the moment the sign-in is
               made, so this is an upsert: it fills in the name and the role on
               that row instead of trying to add a second one. */
            h.Prefer = 'return=representation';
            /* The profile row is written by a database trigger just after the
               sign-in is made, so the first attempt can land before the row
               exists. It is retried until the row is there and carries the name
               and the role that were asked for. */
            var putProfile = function () {
              return window.fetch(CONFIG.db.supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(uid), {
                method: 'PATCH',
                headers: (function () { var hh = DB.h(s2); hh['Content-Type'] = 'application/json'; hh.Prefer = 'return=minimal'; return hh; })(),
                body: JSON.stringify({ email: newEmail, full_name: nm, username: login.toLowerCase(), role: newRole,
                  person_code: (document.getElementById('u-person') || {}).value || null })
              });
            };
            var readProfile = function () {
              return window.fetch(CONFIG.db.supabaseUrl + '/rest/v1/profiles?select=id,role,username,full_name&id=eq.' + encodeURIComponent(uid), {
                headers: DB.h(s2)
              }).then(function (r1) { return r1.ok ? r1.json() : []; });
            };
            var settleProfile = function (tries) {
              return putProfile().then(function (r0) {
                if (!r0.ok && r0.status !== 404) return r0.text().then(function (t) {
                  throw new Error('The sign-in was made but its profile was refused (' + r0.status + '). ' + t.slice(0, 160));
                });
                return readProfile().then(function (rows0) {
                  var row0 = (rows0 && rows0[0]) || null;
                  if (row0 && row0.role === newRole && row0.username === login.toLowerCase()) return row0;
                  if (tries <= 1) throw new Error('The account was made but its profile did not take the role. Open Users & accounts and set the role on that account.');
                  return new Promise(function (res) { setTimeout(res, 1000); }).then(function () { return settleProfile(tries - 1); });
                });
              });
            };
            return settleProfile(8);
          });
        });
      }).then(function () {
        window.alert(nm + ' can sign in now as ' + login.toLowerCase() + '.');
        route();
      }).catch(function (err) {
        if (errEl) errEl.textContent = err.message;
      });
      return;
    }
    if (action === 'account-save') {
      var id = el.getAttribute('data-id');
      var acc = ACCOUNTS.filter(function (x) { return x.id === id; })[0];
      var err2 = document.getElementById('u-err');
      if (!canManageAccounts(AUTH.session())) {
        if (err2) err2.textContent = 'Only the Security Manager can change privileges.';
        return;
      }
      if (acc) {
        acc.privileges = [];
        Array.prototype.forEach.call(document.querySelectorAll('[data-priv]'), function (c) {
          if (c.checked) acc.privileges.push(c.getAttribute('data-priv'));
        });
        route();
      }
      return;
    }
    if (action === 'roster-submit' || action === 'roster-approve') {
      var rsh = el.getAttribute('data-shift'), rdt = el.getAttribute('data-date');
      var sessR = AUTH.session() || { name: '' };
      if (action === 'roster-approve' && !canApproveRoster()) {
        window.alert('Only a Deputy Security Manager can approve a shift.');
        return;
      }
      if (action === 'roster-submit' && !canFillRoster()) {
        window.alert('Only a supervisor or the administrator can send a shift for approval.');
        return;
      }
      var nextStatus = action === 'roster-approve' ? 'approved' : 'submitted';
      el.disabled = true;
      DB.setRosterStatus(rdt, rsh, nextStatus, sessR.name)
        .then(function () {
          if (nextStatus !== 'approved') return DB.markAttendanceStale(rdt, rsh, nextStatus);
          return DB.syncAttendanceFromRoster(rdt, rsh);
        })
        .then(function () { return Promise.all([DB.loadRoster(), DB.loadAttendance()]); })
        .then(function () { el.disabled = false; route(); })
        .catch(function (err) { el.disabled = false; window.alert(err.message); });
      return;
    }
    if (action === 'roster-save') {
      var shCode = el.getAttribute('data-shift'), rDate = el.getAttribute('data-date');
      if (!canFillRoster()) { window.alert('Only a supervisor or the administrator can fill the roster.'); return; }
      var fld = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
      var officers = [].slice.call(document.querySelectorAll('[data-ros-pick="' + shCode + '"]:checked'))
        .map(function (c) { return c.value.trim(); });
      var placeholder = fld('ros-' + shCode + '-placeholder');
      if (placeholder) officers.push(placeholder);
      var team = [['deputy', fld('ros-' + shCode + '-deputy')], ['supervisor', fld('ros-' + shCode + '-supervisor')]];
      if (shCode === 'AM' || shCode === 'DAY') team.unshift(['manager', fld('ros-' + shCode + '-manager')]);
      el.disabled = true;
      Promise.all(team.filter(function (t) { return t[1]; }).map(function (t) {
        return DB.saveShiftTeam(shCode, t[0], t[1], null);
      })).then(function () { return DB.setRosterDay(rDate, shCode, officers); })
        .then(function () { return DB.setRosterStatus(rDate, shCode, 'draft', (AUTH.session() || {}).name || ''); })
        .then(function () { return DB.markAttendanceStale(rDate, shCode, 'draft'); })
        .then(function () { return Promise.all([DB.loadRoster(), DB.loadAttendance()]); })
        .then(function () { el.disabled = false; route(); })
        .catch(function (err) { el.disabled = false; window.alert(err.message); });
      return;
    }
    if (action === 'perm-update') {
      if (!permEdit) { window.alert('That permission could not be opened again. Reload the page and try once more.'); return; }
      var pid = permEdit.id;
      var valU = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
      var rowsU = Array.prototype.slice.call(document.querySelectorAll('#perm-rows tr')).map(function (tr) {
        return Array.prototype.slice.call(tr.querySelectorAll('input')).map(function (i) { return i.value.trim(); });
      }).filter(function (r) { return r.some(function (v) { return v; }); });
      if (!valU('p-name')) { window.alert('Put the holder name in first, then save.'); return; }
      var changes = {
        holder: valU('p-name'),
        zone_id: valU('p-zone') || null,
        purpose: [valU('p-title'), valU('p-dept')].filter(Boolean).join(' · '),
        issued_at: valU('p-issued') || null,
        expiry_date: valU('p-expiry') || null,
        data: { title: valU('p-title'), department: valU('p-dept'), mobile: valU('p-mobile'),
                company: valU('p-company'), items: rowsU }
      };
      el.disabled = true;
      DB.updatePermission(pid, changes).then(function () { return DB.loadPermissions(); })
        .then(function () { permEdit = null; location.hash = '#/permissions/record/' + pid; })
        .catch(function (err) { el.disabled = false; window.alert(err.message); });
      return;
    }
    if (action === 'perm-save') {
      var pk = PERMS[el.getAttribute('data-perm')];
      var sess2 = AUTH.session();
      var val = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
      var itemRows = Array.prototype.slice.call(document.querySelectorAll('#perm-rows tr')).map(function (tr) {
        return Array.prototype.slice.call(tr.querySelectorAll('input')).map(function (i) { return i.value.trim(); });
      }).filter(function (r) { return r.some(function (v) { return v; }); });
      if (!val('p-name')) { window.alert('Put the requester name in first, then sign.'); return; }
      var payload = {
        kind: pk.id, prefix: pk.prefix, serial: null,
        holder: val('p-name'),
        zone_id: val('p-zone') || null,
        purpose: [val('p-title'), val('p-dept')].filter(Boolean).join(' · '),
        status: 'signed',
        issued_at: val('p-issued') || new Date().toISOString(),
        expiry_date: val('p-expiry') || null,
        signed_by: (sess2 && sess2.name) || '',
        signed_at: new Date().toISOString(),
        data: { title: val('p-title'), department: val('p-dept'), mobile: val('p-mobile'),
                company: val('p-company'), items: itemRows }
      };
      permTake(pk.prefix).then(function (serial) {
        payload.serial = serial;
        return DB.createPermission(payload);
      }).then(function () { return Promise.all([DB.loadPermissions(), DB.loadSerials()]); })
        .then(function () { permAlloc = null; route(); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (action === 'password-save') {
      var pwEl = document.getElementById('pw-new');
      var pwNew = pwEl ? pwEl.value : '';
      var pwMsg = document.getElementById('pw-msg');
      var pwBad = passwordRule(pwNew);
      if (pwBad) { if (pwMsg) pwMsg.textContent = pwBad; return; }
      if (pwMsg) pwMsg.textContent = 'Saving…';
      AUTH.fresh().then(function (s2) {
        return window.fetch(CONFIG.db.supabaseUrl + '/auth/v1/user', {
          method: 'PUT',
          headers: { apikey: CONFIG.db.supabaseAnonKey, Authorization: 'Bearer ' + s2.token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pwNew })
        });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('The change was refused (' + r.status + '). ' + t.slice(0, 140)); });
        if (pwMsg) pwMsg.textContent = 'Saved. Use the new password the next time you sign in.';
        if (pwEl) pwEl.value = '';
      }).catch(function (err) { if (pwMsg) pwMsg.textContent = err.message; });
      return;
    }
    if (action === 'incident-submit') {
      var sid = el.getAttribute('data-id');
      el.disabled = true;
      DB.setStatus(sid, 'submitted').then(function () { return DB.load(); }).then(function () {
        route();
      }).catch(function (err) { el.disabled = false; window.alert(err.message); });
      return;
    }
    if (action === 'incident-close') {
      var cid = el.getAttribute('data-id');
      DB.setStatus(cid, 'closed').then(function () { return DB.load(); }).then(function () { route(); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (action === 'incident-update') {
      var stU = editingDraft ? typeOf(editingDraft.type) : null;
      if (!stU) { window.alert('That draft could not be opened again. Reload the page and try once more.'); return; }
      var schemaU = FORM_SCHEMA[stU.id] || [];
      var missingU = [];
      schemaU.forEach(function (sec) {
        sec.fields.forEach(function (f) {
          if (!f.required || f.type === 'auto' || f.type === 'files') return;
          if (!isVisible(f)) return;
          var vU = fieldValue(f.id);
          if (vU === '' || (Array.isArray(vU) && !vU.length)) missingU.push(f);
        });
      });
      if (missingU.length) {
        missingU.forEach(function (f) { setError(f.id, 'Needed before the report can be saved.'); });
        var mbU = document.getElementById('save-msg');
        var mU = 'Still needed: ' + missingU.map(function (f) { return f.label; }).slice(0, 8).join(', ') +
          (missingU.length > 8 ? ', and ' + (missingU.length - 8) + ' more' : '') + '. Nothing was saved.';
        if (mbU) { mbU.textContent = mU; mbU.hidden = false; } else { window.alert(mU); }
        return;
      }
      var payloadU = { type: stU.id, data: {} };
      schemaU.forEach(function (sec) {
        sec.fields.forEach(function (f) {
          if (f.type === 'auto' || f.type === 'files') return;
          if (!isVisible(f)) return;
          var v2 = fieldValue(f.id);
          if (v2 === '' || (Array.isArray(v2) && !v2.length)) return;
          payloadU.data[f.id] = v2;
        });
      });
      var occU = payloadU.data.occurred_date || payloadU.data.date_of_incident || payloadU.data.date;
      if (occU) payloadU.occurred_at = occU;
      payloadU.site = payloadU.data.site || null;
      payloadU.location = payloadU.data.location || payloadU.data.place || null;
      payloadU.summary = payloadU.data.summary || payloadU.data.title || (stU.name + ' reported');
      var msgU = document.getElementById('save-msg');
      if (msgU) { msgU.textContent = 'Saving the draft…'; msgU.hidden = false; }
      DB.updateIncident(editingDraft.dbId, payloadU).then(function () {
        return DB.load();
      }).then(function () {
        editingDraft = null;
        location.hash = '#/incidents/all';
        route();
      }).catch(function (err) {
        var boxU = document.getElementById('save-msg');
        if (boxU) { boxU.textContent = err.message; boxU.hidden = false; } else { window.alert(err.message); }
      });
      return;
    }
    if (action === 'incident-save') {
      var st = typeOf(el.getAttribute('data-type'));
      var chosenSub = subByCode(el.getAttribute('data-sub'));
      var chosenMain = chosenSub ? catById(chosenSub.parent_id) : null;
      var schema2 = withDocs(withPerson(FORM_SCHEMA[st.id])) || [];
      /* A report that says nothing is not a report. Every field marked required
         has to carry a value before anything is written, and the ones still
         empty are named on the screen. */
      var missing = [];
      schema2.forEach(function (sec) {
        sec.fields.forEach(function (f) {
          if (!f.required || f.type === 'auto' || f.type === 'files') return;
          if (!isVisible(f)) return;
          var v0 = fieldValue(f.id);
          if (v0 === '' || (Array.isArray(v0) && !v0.length)) missing.push(f);
        });
      });
      if (missing.length) {
        missing.forEach(function (f) { setError(f.id, 'Needed before the report can be saved.'); });
        var mb = document.getElementById('save-msg');
        var mtxt = 'Still needed: ' + missing.map(function (f) { return f.label; }).slice(0, 8).join(', ') +
          (missing.length > 8 ? ', and ' + (missing.length - 8) + ' more' : '') + '. Nothing was saved.';
        if (mb) { mb.textContent = mtxt; mb.hidden = false; } else { window.alert(mtxt); }
        var firstEl = fieldNodes(missing[0].id)[0];
        if (firstEl && firstEl.scrollIntoView) { try { firstEl.scrollIntoView({ block: 'center' }); firstEl.focus(); } catch (e) {} }
        return;
      }
      /* Saved, not sent: a report is written as a draft and only reaches the
         review queue when its author submits it. */
      var payload = { type: st.id, status: 'draft', data: {} };
      if (chosenSub) {
        payload.sub_code = chosenSub.code;
        payload.sub_name = chosenSub.name;
        payload.category_code = chosenMain ? chosenMain.code : null;
        payload.category_name = chosenMain ? chosenMain.name : null;
      }
      schema2.forEach(function (sec) {
        sec.fields.forEach(function (f) {
          if (f.type === 'auto' || f.type === 'files') return;
          if (!isVisible(f)) return;
          var v = fieldValue(f.id);
          if (v === '' || (Array.isArray(v) && !v.length)) return;
          payload.data[f.id] = v;
        });
      });
      var occ = payload.data.occurred_date || payload.data.date_of_incident || payload.data.date;
      if (occ) payload.occurred_at = occ;
      payload.site = payload.data.site || null;
      payload.location = payload.data.location || payload.data.place || null;
      payload.summary = payload.data.summary || payload.data.title || (st.name + ' reported');
      var msg = document.getElementById('save-msg');
      if (msg) { msg.textContent = 'Saving the draft…'; msg.hidden = false; }
      /* The reference carries the subcategory code: GLF-2027-0007. */
      DB.nextIncidentReference(chosenSub ? chosenSub.code : (st.code || 'INC')).then(function (ref) {
        if (ref) payload.reference = ref;
        return DB.createIncident(payload);
      }).then(function (row) {
        /* the person this record is filed against: picked, matched by name, or
           registered once if the name is new */
        if (!window.SMAO_PEOPLE || !row) return row;
        var pin = document.getElementById('f-person_name');
        if (pin && pin.offsetParent === null) return row;
        return window.SMAO_PEOPLE.resolve(pin).then(function (pid) {
          if (!pid) return row;
          return window.SMAO_PEOPLE.record(pid, {
            kind: 'incident', ref_id: row.id, reference: row.reference,
            occurred_at: payload.occurred_at || new Date().toISOString(),
            category_code: payload.category_code || null, category_name: payload.category_name || null,
            sub_code: payload.sub_code || null, sub_name: payload.sub_name || null,
            title: payload.summary || null, detail: (payload.data.narrative || payload.data.description || '').slice(0, 600),
            area: payload.location || null, site: payload.site || null,
            status: payload.status || null, severity: payload.data.severity || null
          }).then(function () {
            return AUTH.fresh().then(function (s3) {
              return window.fetch(DB.url('incidents?id=eq.' + row.id), {
                method: 'PATCH', headers: DB.h(s3), body: JSON.stringify({ person_id: pid })
              });
            });
          }).then(function () { return row; });
        }).catch(function (e) {
          /* The report is already saved; a person that could not be recorded is
             reported, not turned into a lost report. */
          window.console.warn('person: ' + e.message);
          return row;
        });
      }).then(function (row) {
        /* A company or a labour name, when the category asks for one. */
        var cins = [document.getElementById('f-company_name'), document.getElementById('f-labour_name')]
          .filter(function (e) { return e && e.offsetParent !== null; });
        var cin = cins[0];
        if (!window.SMAO_PEOPLE || !cin || !cin.value.trim() || !row || !row.id) return row;
        return window.SMAO_PEOPLE.resolveCompany(cin).then(function (cid) {
          if (!cid) return row;
          return AUTH.fresh().then(function (s4) {
            return window.fetch(DB.url('incidents?id=eq.' + row.id), {
              method: 'PATCH', headers: DB.h(s4), body: JSON.stringify({ company_id: cid })
            });
          }).then(function () { return row; });
        }).catch(function (e) { window.console.warn('company: ' + e.message); return row; });
      }).then(function () {
        return DB.load();
      }).then(function () {
        location.hash = '#/incidents/all';
        route();
        var box = document.getElementById('save-msg');
        if (box) { box.textContent = 'Saved as a draft. It stays out of the review queue until you submit it.'; box.hidden = false; }
      }).catch(function (err) {
        var box2 = document.getElementById('save-msg');
        if (box2) { box2.textContent = err.message; box2.hidden = false; } else { window.alert(err.message); }
      });
      return;
    }
    if (action === 'hier-examples') {
      hierHideExamples = !hierHideExamples;
      route();
      return;
    }
    if (action === 'print-page') { window.print(); return; }
    if (action === 'sign-out') {
      AUTH.signOut();
      location.replace('#/login');
      route();
      return;
    }
    if (action === 'risk-save') {
      var rf = {};
      Array.prototype.forEach.call(document.querySelectorAll('[data-field]'), function (f) {
        var id = f.getAttribute('data-field');
        if (rf[id] !== undefined) return;
        var v = fieldValue(id);
        if (v === '' || (Array.isArray(v) && !v.length)) return;
        rf[id] = v;
      });
      if (!rf.risk_title) { window.alert('The risk title is needed.'); return; }
      var lik = parseInt(String(rf.likelihood || '0').split(' ')[0], 10) || 0;
      var imp = parseInt(String(rf.impact || '0').split(' ')[0], 10) || 0;
      var row = {
        id: 'RSK-' + new Date().getFullYear() + '-' + String(Date.now()).slice(-5),
        title: rf.risk_title, category: rf.category || null, site: rf.location || null,
        likelihood: lik, impact: imp, score: lik * imp, owner: rf.owner || null,
        status: 'Open',
        data: { raised: rf.raised || null, review: rf.review || null, description: rf.description || '',
                existing_controls: rf.existing_controls || '', mitigations: rf.mitigations || '',
                action_owner: rf.action_owner || '', target_date: rf.target_date || null,
                incident_link: rf.incident_link || '' }
      };
      DB.createRisk(row).then(function () { return DB.loadRisks(); })
        .then(function () { go('#/risk'); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (action === 'risk-cell') {
      var lik = Number(el.getAttribute('data-lik')), imp = Number(el.getAttribute('data-imp'));
      riskCell = (riskCell && riskCell.lik === lik && riskCell.imp === imp) ? null : { lik: lik, imp: imp };
      if ((location.hash || '').indexOf('/risk') === -1) { go('#/risk'); } else { route(); }
    }
    if (action === 'risk-cell-clear') { riskCell = null; route(); }
    if (action === 'loc-add') {
      var field = document.getElementById('loc-new');
      var name = field ? field.value.trim() : '';
      if (!name) return;
      if (CONFIG.db.mode === 'supabase' && CONFIG.db.writesEnabled && !!(AUTH.session() && AUTH.session().token)) {
        DB.createLocation(name).then(function () { return DB.loadLocations(); }).then(function () { route(); })
          .catch(function (err) { window.alert(err.message); });
        return;
      }
      locations().push({ id: 'loc-' + Date.now(), name: name, active: true });
      route();
    }
    if (action === 'loc-rename') {
      var lid = el.getAttribute('data-loc');
      var input = document.getElementById('loc-' + lid);
      var newName = input ? input.value.trim() : '';
      var hit = locations().filter(function (l) { return l.id === lid; })[0];
      if (!(hit && newName && newName !== hit.name)) return;
      if (CONFIG.db.mode === 'supabase' && CONFIG.db.writesEnabled && !!(AUTH.session() && AUTH.session().token)) {
        DB.updateLocation(lid, { name: newName }).then(function () { return DB.loadLocations(); }).then(function () { route(); })
          .catch(function (err) { window.alert(err.message); });
        return;
      }
      hit.name = newName; route();
    }
    if (action === 'loc-toggle') {
      var tid = el.getAttribute('data-loc');
      var target = locations().filter(function (l) { return l.id === tid; })[0];
      if (!target) return;
      if (CONFIG.db.mode === 'supabase' && CONFIG.db.writesEnabled && !!(AUTH.session() && AUTH.session().token)) {
        var row = DB.locs.filter(function (r) { return r.id === tid; })[0] || {};
        var data = row.data || {};
        data.active = !target.active;
        DB.updateLocation(tid, { data: data }).then(function () { return DB.loadLocations(); }).then(function () { route(); })
          .catch(function (err) { window.alert(err.message); });
        return;
      }
      target.active = !target.active; route();
    }
    if (action === 'print-heatmap') {
      document.body.classList.add('print-heatmap');
      window.print();
      window.setTimeout(function () { document.body.classList.remove('print-heatmap'); }, 800);
    }
    if (action === 'validate') { syncConditions(); var r = validateAll(); focusFirstError(); el.blur(); }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-field')) {
      if (e.target.getAttribute('data-field') === 'narrative') lastNarrative = e.target.value;
      touchedFields[e.target.getAttribute('data-field')] = true;
      syncConditions(); validateAll('touched'); updateCounters(); updatePriorityPanel();
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-field')) {
      touchedFields[e.target.getAttribute('data-field')] = true;
      syncConditions(); validateAll('touched'); updatePriorityPanel();
    }
    if (e.target.id === 'rec-select') { selectedRef = e.target.value; route(); }
    if (e.target.id === 'rec-type') { reportFilterType = e.target.value; selectedRef = null; route(); }
    if (e.target.id === 'stat-period') { statPeriod = e.target.value; route(); }
  });

  var menuBtn = document.getElementById('menu-btn');
  var sidebar = document.getElementById('sidebar');
  var scrim = document.getElementById('scrim');
  function setMenu(open) {
    sidebar.classList.toggle('open', open);
    scrim.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  menuBtn.addEventListener('click', function () { setMenu(!sidebar.classList.contains('open')); });
  scrim.addEventListener('click', function () { setMenu(false); });

  window.addEventListener('hashchange', route);

  /* Expose the config so the next stage (Supabase wiring) has one entry point. */
  (function () {
    var strip = null;
    function paint() {
      if (!strip) {
        strip = document.createElement('div');
        strip.id = 'smao-offline';
        strip.setAttribute('role', 'status');
        strip.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#7f1d1d;color:#fff;' +
          'font:600 13px/1.4 system-ui,sans-serif;padding:8px 14px;text-align:center';
        document.body.appendChild(strip);
      }
      strip.textContent = 'There is no connection. The app is showing the saved pages only, and nothing you save will be stored.';
      strip.style.display = navigator.onLine ? 'none' : 'block';
      /* The sidebar foot said "Database ready" while the app was offline, which
         is a header that lies. It says what is true in each state. */
      var envHead = document.querySelector('.env-head');
      if (envHead) envHead.innerHTML = '<span class="dot" aria-hidden="true"></span> ' +
        (navigator.onLine ? 'Database ready · Frankfurt' : 'No connection · saved pages only');
    }
    window.addEventListener('online', paint);
    window.addEventListener('offline', paint);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  })();

  /* The sidebar groups: a click on the heading folds its subcategories away, and
     the group that holds the page on screen is always open. */
  document.addEventListener('click', function (e) {
    var h = e.target.closest ? e.target.closest('[data-nav-toggle]') : null;
    if (!h) return;
    var g = h.parentNode;
    var collapsed = g.classList.toggle('collapsed');
    h.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });

  window.SMAO = { config: CONFIG, types: INCIDENT_TYPES, formSchema: FORM_SCHEMA, store: Store, db: DB, auth: AUTH,
                  route: route,
                  /* one clock for every screen: Africa/Cairo, offset stated */
                  fmtDate: fmtDate, fmtStamp: fmtStamp,
                  /* the accounts, so a person's page can say whether they have a login */
                  accounts: function () { return ACCOUNTS; },
                  /* The live zone list, so other sections (emergency plans) show
                     exactly the zones this register shows. */
                  zones: function () {
                    return locations().filter(function (l) { return l.active; })
                      .map(function (l) { return { id: l.id, name: l.name }; });
                  } };

  /* The incidents come from the database now, so the first render waits for
     them; if the read fails the app still opens and says so. */
  route();
  if (CONFIG.db.mode === 'supabase' && AUTH.session()) {
    Promise.all([DB.load(), DB.loadCategories(), DB.loadIncidentCounts(), DB.loadPermissions(), DB.loadTitles(), DB.loadPeople(), DB.loadAttendance(), DB.loadKeys(), DB.loadLocations(), DB.loadRisks(), DB.loadSerials(), DB.loadRoster()])
      .then(function () { return loadAccountsFromDb(); })
    .then(function () { return window.SMAO_POLICY ? window.SMAO_POLICY.load() : null; })
    .then(function () { return window.SMAO_EMERGENCY ? window.SMAO_EMERGENCY.load() : null; })
    .then(function () { route(); });
  }
})();

/* ---------------------------------------------------------------------------
   A save that fails must say so. Every module reports its own errors where it
   can; this is the net under them, so a rejected save never disappears into a
   closed form. Plain words, never a Postgres code. */
(function () {
  'use strict';

  function plain(reason) {
    var t = String((reason && (reason.message || reason)) || '').toLowerCase();
    if (/jwt|token|401/.test(t)) return 'Your session has expired. Sign in again and the save will go through.';
    if (/row-level security|permission denied|42501/.test(t)) return 'The database refused this save: this account is not allowed to change that record.';
    if (/duplicate key|23505/.test(t)) return 'That record already exists. Change the number or the code and save again.';
    if (/check constraint|23514/.test(t)) return 'One of the values is not allowed here. Check the shift, the status and the dates.';
    if (/not-null|null value|23502/.test(t)) return 'A required value was empty, so nothing was saved.';
    if (/foreign key|23503/.test(t)) return 'That record points at something that is no longer there, so nothing was saved.';
    if (/failed to fetch|networkerror|load failed/.test(t)) return 'The connection dropped before the save finished. Check the connection and press Save again.';
    var short = String((reason && reason.message) || '').replace(/\s+/g, ' ').slice(0, 140);
    return short ? 'That did not save. ' + short : 'That did not save, and the app could not tell why.';
  }

  window.SMAO_FAIL = function (reason, where) {
    try {
      var host = document.getElementById('view') || document.body;
      var old = document.getElementById('smao-fail');
      if (old) old.remove();
      var box = document.createElement('div');
      box.id = 'smao-fail';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'margin:0 0 14px;padding:12px 14px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;border-radius:10px;font:14px/1.45 system-ui,sans-serif';
      box.innerHTML = '<strong>Nothing was saved.</strong> ' +
        String(plain(reason)).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }) +
        (where ? ' <span style="opacity:.75">(' + String(where).replace(/[<>&]/g, '') + ')</span>' : '') +
        ' <button type="button" style="margin-left:8px;border:0;background:none;color:#991b1b;text-decoration:underline;cursor:pointer">Close</button>';
      box.querySelector('button').onclick = function () { box.remove(); };
      host.insertBefore(box, host.firstChild);
      if (host.scrollIntoView) host.scrollIntoView({ block: 'start' });
    } catch (e) { /* the banner must never become the failure */ }
  };

  window.addEventListener('unhandledrejection', function (e) {
    window.SMAO_FAIL(e.reason, 'uncaught save');
  });
})();
