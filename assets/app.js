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
      icon: 'i-alert',    blurb: 'Any vehicle with an object or with another vehicle: what was involved, the damage, the injuries and what was reported.' }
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
        { id: 'site', label: 'Site', type: 'location', required: true,
        hint: 'The building or property' },
        { id: 'area_type', label: 'Area type', type: 'select', required: true,
          options: ['Office', 'Store', 'Car park', 'Site'] }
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
          hint: 'Photo and document upload opens when saving is switched on' }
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
      { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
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
        hint: 'Photo and document upload opens when saving is switched on' }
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
      { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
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
      { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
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

  var FORM_SCHEMA = { theft: THEFT_SCHEMA, sabotage: null, fire: null, risk: null,
                      harassment: HARASSMENT_SCHEMA, violence: VIOLENCE_SCHEMA, injury: INJURY_SCHEMA,
                      collision: COLLISION_SCHEMA };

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
      { id: 'site', label: 'Site', type: 'location', required: true,
        hint: 'The building or property' },
      { id: 'area_type', label: 'Area type', type: 'select', required: true,
        options: ['Office', 'Store', 'Car park', 'Site'] }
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
        hint: 'Photo and document upload opens when saving is switched on' }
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
        { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
        { id: 'area_type', label: 'Area type', type: 'select', required: true,
          options: ['Office', 'Store', 'Car park', 'Site'] }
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
          hint: 'Photo and document upload opens when saving is switched on' }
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
    load: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) { DB.loaded = true; return Promise.resolve([]); }
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incidents?select=*&order=reported_at.desc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) {
        if (!r.ok) throw new Error('refused ' + r.status);
        return r.json();
      }).then(function (rows) {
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
        created_at: r.reported_at, site: r.site, location: r.location,
        narrative: d.narrative || r.summary || '',
        fields: d, total_value: r.total_value
      };
    },
    risks: [],
    loadRisks: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('risks?select=*&order=id.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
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
        return window.fetch(DB.url('locations?select=*&order=name.asc&limit=500'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        DB.locs = rows; return rows;
      }).catch(function () { DB.locs = []; return []; });
    },
    createLocation: function (name) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to add a site.'));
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
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change a site.'));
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
        return window.fetch(DB.url('keys_register?select=*&order=id.asc&limit=2000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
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
    loadAttendance: function (year) {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve({});
      var y = year || new Date().getFullYear();
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('attendance_days?select=person_code,day,code&day=gte.' + y + '-01-01&day=lte.' + y + '-12-31&limit=50000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        var map = {};
        rows.forEach(function (r) { map[r.person_code + '|' + r.day] = r.code; });
        DB.att = map;
        return map;
      }).catch(function () { DB.att = {}; return {}; });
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
    loadPermissions: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('permissions?select=*&order=serial.desc&limit=500'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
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

  function typeOf(id) {
    return INCIDENT_TYPES.filter(function (t) { return t.id === id; })[0] || null;
  }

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
    var monthKeys = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
                       label: d.toLocaleString('en-US', { month: 'short' }), count: 0 });
    }
    var cutoff = new Date(now.getTime() - 30 * 864e5);
    rows.forEach(function (r) {
      if (s.byType[r.type] !== undefined) s.byType[r.type] += 1;
      if (s.byStatus[r.status] !== undefined) s.byStatus[r.status] += 1;
      var d = new Date(r.created_at);
      if (isNaN(d)) return;
      var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      var m = monthKeys.filter(function (x) { return x.key === k; })[0];
      if (m) m.count += 1;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) s.thisMonth += 1;
      if (d >= cutoff) s.last30 += 1;
    });
    s.months = monthKeys;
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
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function fmtStamp(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
           ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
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
    { re: /^\/incidents\/new\/([a-z]+)$/, view: viewForm, nav: 'incidents', title: 'Incident form',
      crumb: ['Security incident report', 'Form'] },
    { re: /^\/incidents\/all$/,     view: viewAllIncidents, nav: 'incidents',  title: 'All incidents',
      crumb: ['Security incident report', 'All incidents'] },
    { re: /^\/login$/,             view: viewLogin,       nav: '',            title: 'Sign in',
      crumb: ['Sign in'] },
    { re: /^\/risk\/dashboard$/,    view: viewRiskDashboard, nav: 'risk',      title: 'Risk dashboard',
      crumb: ['Risk', 'Risk dashboard'] },
    { re: /^\/permissions$/,        view: viewPermissions, nav: 'permissions', title: 'Security permissions',
      crumb: ['Permissions'] },
    { re: /^\/permissions\/(entry|exit|labour|vehicle|in|out)$/, view: viewPermission, nav: 'permissions', title: 'Security permission',
      crumb: ['Permissions', 'Form'] },
    { re: /^\/locations$/,          view: viewLocations,   nav: 'locations',   title: 'Locations',
      crumb: ['Settings', 'Locations'] },
    { re: /^\/keys(\/.*)?$/,       view: viewKeys,        nav: 'keys',        title: 'Keys Management',
      crumb: ['Workspace', 'Keys Management'] },
    { re: /^\/reports\/inventory$/, view: viewKeys,        nav: 'inventory',   title: 'General inventory report',
      crumb: ['Reports', 'General inventory report'] },
    { re: /^\/attendance(\/\d{4}(\/\d{1,2})?)?$/, view: viewHR, nav: 'attendance', title: 'Attendance',
      crumb: ['Workspace', 'Attendance'] },
    { re: /^\/manpower(\/.*)?$/,    view: viewHR, nav: 'manpower',   title: 'Manpower',
      crumb: ['Workspace', 'Manpower'] },
    { re: /^\/reports\/risk$/,      view: viewRiskReport,  nav: 'riskreport',  title: 'Risk report',
      crumb: ['Reports', 'Risk report'] },
    { re: /^\/risk\/new$/,          view: viewRiskForm,    nav: 'risk',        title: 'New risk',
      crumb: ['Risk', 'New risk'] },
    { re: /^\/risk$/,               view: viewRisks,       nav: 'risk',        title: 'Risk Assessment',
      crumb: ['Risk', 'Risk Assessment'] },
    { re: /^\/hierarchy$/,          view: viewHierarchy,   nav: 'hierarchy',   title: 'Hierarchy',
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

  function downloadIncidentExport(kind) {
    var go = function () {
      if (kind === 'docx' && window.SMAO_EXPORT_DOCX) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX), 'THF-2026-0007.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      } else if (window.SMAO_EXPORT_PDF) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_PDF), 'THF-2026-0007.pdf', 'application/pdf');
      }
    };
    var ready = kind === 'docx' ? window.SMAO_EXPORT_DOCX : window.SMAO_EXPORT_PDF;
    if (ready) return go();
    loadScript(kind === 'docx' ? 'exports/docx-data.js' : 'exports/pdf-data.js', go);
  }

  /* --------------------------------------------------------------- sign in */

  /* Nothing in this app renders before a session exists. The check is here,
     in one place, so every route is behind it. */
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
      var want = String(username || '').trim().toLowerCase();
      var db = CONFIG.db;
      if (db.mode === 'supabase' && db.supabaseUrl) {
        return window.fetch(db.supabaseUrl + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: db.supabaseAnonKey },
          body: JSON.stringify({ email: want + '@smao.local', password: password })
        }).then(function (r) {
          if (r.status === 400 || r.status === 401) return null;
          if (!r.ok) throw new Error('offline');
          return r.json();
        }).then(function (j) {
          if (!j) return null;
          var uid = j.user && j.user.id;
          return window.fetch(db.supabaseUrl + '/rest/v1/profiles?select=username,full_name,role&id=eq.' + uid, {
            headers: { apikey: db.supabaseAnonKey, Authorization: 'Bearer ' + j.access_token }
          }).then(function (r2) { return r2.ok ? r2.json() : []; }).then(function (rows) {
            var p = (rows && rows[0]) || {};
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
          '<div class="who who-login"><span><b>Client</b> National Sky</span>'
            + '<span><b>Service provider</b> Musanda Security Services</span></div>' +
          '<h1>Sign in</h1>' +
          '<p class="lede">This application holds incident and risk records. Nothing opens until you sign in.</p>' +
          '<div class="login-form">' +
            '<div class="login-err" id="li-err" role="alert"></div>' +
            '<div class="fld"><label class="f-lbl" for="li-user">Username</label>' +
              '<input class="inp" id="li-user" type="text" autocomplete="username" autocapitalize="none"></div>' +
            '<div class="fld"><label class="f-lbl" for="li-pass">Password</label>' +
              '<input class="inp" id="li-pass" type="password" autocomplete="current-password"></div>' +
            '<button class="btn btn-accent login-btn" data-action="sign-in">Sign in</button>' +
          '</div>' +
          '<div class="login-foot">' +
            '<p class="small muted">Accounts are created by the Security Manager inside the app. ' +
            'No account is created here, and nothing is sent by email.</p>' +
            (AUTH.accounts().some(function (a) { return a.review; })
              ? '<p class="small demo-note">Review logins exist for the review only: <code>manager</code>, ' +
                '<code>deputy</code> and <code>admin</code>. They are removed once the review is finished.</p>'
              : '') +
          '</div>' +
        '</div></div>',
      actions: ''
    };
  }

  function route() {
    var path = (location.hash || '#/').replace(/^#/, '') || '/';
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
    document.getElementById('view').focus({ preventScroll: true });

    var crumbs = (lastCrumbExtra || match.crumb).slice();
    lastCrumbExtra = null;
    document.getElementById('crumbs').innerHTML = renderCrumbs(crumbs);
    var top = out.actions || '';
    if (session) {
      top += '<span class="user-chip"><span class="uc-name">' + esc(session.name) + '</span>' +
        '<span class="uc-role">' + esc(ROLE_LABEL[session.role] || session.role) + '</span>' +
        '<button class="btn btn-sm btn-ghost" data-action="sign-out">Sign out</button></span>';
    }
    document.getElementById('topbar-actions').innerHTML = top;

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
    admin: 'Administrator'
  };

  /* ------------------------------------------------------- what a role opens
     The menu is built from this, and route() refuses a section the role does not
     hold, so typing the URL does not get round it. */
  var SECTION_LABEL = {
    home: 'Home', incidents: 'Security incident report', locations: 'Sites', keys: 'Keys Management',
    permissions: 'Security permissions', risk: 'Risk Assessment', hierarchy: 'Hierarchy',
    users: 'Users & accounts', manpower: 'Manpower', attendance: 'Attendance', dashboard: 'Dashboard',
    inventory: 'General inventory report', riskreport: 'Risk report', individual: 'Individual report',
    statistical: 'Statistical report', allreports: 'All incident reports', monthly: 'Monthly incidents',
    turnover: 'Monthly turnover'
  };

  var ROLE_SECTIONS = {
    security_manager: '*',
    deputy_security_manager: ['home', 'incidents', 'locations', 'keys', 'permissions', 'risk', 'hierarchy',
      'manpower', 'dashboard', 'inventory', 'riskreport', 'individual', 'statistical', 'allreports',
      'monthly', 'turnover'],
    admin: ['home', 'permissions', 'manpower', 'attendance'],
    administrator: ['home', 'permissions', 'manpower', 'attendance']
  };

  function canSee(sec) {
    var s = AUTH.session();
    if (!s) return false;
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

  function team() {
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

  function hierEmpty(title, note) {
    return '<div class="org-card is-empty"><span class="org-txt"><span class="org-n">' + esc(title) + '</span>' +
      '<span class="org-r">' + esc(note) + '</span></span></div>';
  }

  function viewHierarchy() {
    function shown(a) { return !a.archived && !(hierHideExamples && a.example); }
    var managers = ACCOUNTS.filter(function (a) { return a.role === 'security_manager' && shown(a); });
    var deputies = ACCOUNTS.filter(function (a) { return a.role === 'deputy_security_manager' && shown(a); });
    var admins = ACCOUNTS.filter(function (a) { return a.role === 'administrator' && shown(a); });
    var examplesShown = ACCOUNTS.filter(function (a) { return a.example && !a.archived; }).length;
    var archived = ACCOUNTS.filter(function (a) { return !!a.archived; });

    var tree = '<div class="org-scroll"><div class="org2">' +
      '<div class="org2-label">Security Manager</div>' +
      '<div class="org2-level">' + (managers.length
        ? managers.map(function (a) { return hierNode(a, 'is-manager'); }).join('')
        : hierEmpty('No Security Manager yet', 'Add one on the Users & accounts screen')) + '</div>' +
      '<div class="org2-stem"></div>' +
      '<div class="org2-label">Deputy Security Managers · same level</div>' +
      '<div class="org2-level">' + (deputies.length
        ? deputies.map(function (a) { return hierNode(a, 'is-deputy'); }).join('')
        : hierEmpty('No Deputy Security Manager yet', 'Add one on the Users & accounts screen')) + '</div>' +
      '<div class="org2-stem"></div>' +
      '<div class="org2-label">Administrator · manpower and attendance</div>' +
      '<div class="org2-level">' + (admins.length
        ? admins.map(function (a) { return hierNode(a, 'is-admin'); }).join('')
        : hierEmpty('No Administrator yet', 'Add one on the Users & accounts screen')) + '</div>' +
    '</div></div>';

    var summary = managers.length + ' ' + (managers.length === 1 ? 'manager' : 'managers') + ' · ' +
      deputies.length + ' ' + (deputies.length === 1 ? 'deputy' : 'deputies') + ' · ' +
      admins.length + ' ' + (admins.length === 1 ? 'administrator' : 'administrators') +
      (archived.length ? ' · ' + archived.length + ' archived' : '');

    return {
      title: 'Hierarchy',
      html: '<div class="page-head"><div>' +
          '<p class="eyebrow">Team</p><h1>Hierarchy</h1>' +
          '<p class="lede">The reporting line as it stands today, drawn from the accounts themselves: the Security Manager at the top, ' +
          'every Deputy Security Manager on the same level under him, and the Administrator below, who keeps the manpower and attendance registers. ' +
          'Tap any box to open that account.</p>' +
        '</div><div class="actions"><a class="btn btn-ghost" href="#/users">' + icon('i-report') + 'Users &amp; accounts</a></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Reporting line</h2>' +
          '<div class="sub">' + esc(summary) + '</div></div>' +
          '<div class="right">' + (examplesShown
            ? '<button class="btn btn-sm btn-ghost" data-action="hier-examples">' +
              (hierHideExamples ? 'Show example accounts' : 'Hide example accounts') + '</button>'
            : '') +
            '<span class="chip ok">Built from the accounts</span></div></div>' +
          '<div class="card-body">' + tree + '</div>' +
          '<div class="card-foot"><span class="small muted">A role with nobody in it is shown plainly. The chart redraws as soon as an account is added, archived or its role changes. ' + (hierHideExamples ? 'Example accounts are hidden.' : 'Accounts marked as examples are sample rows, not people.') + '</span></div>' +
        '</section>' +
        (archived.length ? '<section class="card"><div class="card-head"><div><h2>Archived accounts</h2>' +
          '<div class="sub">Kept for the record, not in the reporting line</div></div></div>' +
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
    { id: 'manpower.view',    label: 'See the manpower register',   group: 'Manpower' },
    { id: 'manpower.edit',    label: 'Add and change people',       group: 'Manpower' },
    { id: 'attendance.view',  label: 'See attendance sheets',       group: 'Attendance' },
    { id: 'attendance.edit',  label: 'Enter and change attendance', group: 'Attendance' },
    { id: 'reports.view',     label: 'Open the reports',            group: 'Reports' },
    { id: 'reports.export',   label: 'Print and export documents',  group: 'Reports' },
    { id: 'sites.manage',     label: 'Manage the sites list',       group: 'Settings' },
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
    var rows = ACCOUNTS.map(function (a) {
      return '<tr><td><strong>' + esc(a.name) + '</strong></td>' +
        '<td class="mono">' + esc(a.username) + '</td>' +
        '<td>' + esc(ROLE_LABEL[a.role] || a.role) + '</td>' +
        '<td class="num muted">' + a.privileges.length + ' of ' + PRIVILEGES.length + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/users/' + encodeURIComponent(a.id) + '">' +
          (canManage ? 'Privileges' : 'View') + '</a></td></tr>';
    }).join('');

    var createForm = '<section class="card"><div class="card-head"><div><h2>Create an account</h2>' +
        '<div class="sub">Only the Security Manager creates accounts and sets what each one can reach. ' +
          'The administrator keeps Manpower and Attendance and their reports, and reports to the Security Manager.</div></div>' +
        '<div class="right">' + (canManage ? '<span class="chip ok">Allowed</span>' : '<span class="chip">Security Manager only</span>') + '</div></div>' +
      '<div class="card-body"><div class="f-grid">' +
        '<div class="fld"><label class="f-lbl" for="u-name">Full name</label>' +
          '<input class="inp" id="u-name" type="text" placeholder="Hassan Ragab"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint">The username follows the name: H for Hassan, plus Ragab.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-login">Username</label>' +
          '<input class="inp" id="u-login" type="text" placeholder="Hragab" autocapitalize="none"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint" id="u-login-note">Case does not matter: Hragab and hragab are the same account.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-pass">Password</label>' +
          '<input class="inp" id="u-pass" type="password" autocomplete="new-password"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint">8 characters or more, letters and digits.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-role">Role</label><select class="inp" id="u-role"' + (canManage ? '' : ' disabled') + '>' +
          '<option value="deputy_security_manager">Deputy Security Manager</option>' +
          '<option value="security_manager">Security Manager</option>' +
          '<option value="administrator">Administrator</option></select></div>' +
      '</div>' +
      '<div class="priv-wrap"><div class="priv-title">Privileges for this account</div>' + privilegeList([], !canManage) + '</div>' +
      '<div class="u-err" id="u-err" role="alert"></div></div>' +
      '<div class="card-foot"><button class="btn btn-accent" data-action="account-create"' + (canManage ? '' : ' disabled') + '>Create the account</button>' +
      '<span class="small muted">Saved in this session only: accounts switch on with sign-in and the database.</span></div></section>';

    var matrix = '<section class="card"><div class="card-head"><div><h2>What each role can do</h2>' +
        '<div class="sub">Read from the same list the menu and the pages use, so it cannot drift</div></div>' +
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
        'signs and prints permissions, and has no attendance. The Administrator keeps attendance, permissions and manpower, ' +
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
          '<div class="right"><span class="chip pending">Session only until sign-in is on</span></div></div>' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th class="num">Privileges</th><th></th></tr></thead><tbody>' +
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
            '<span class="small muted">Saved in this session only.</span></div></div></section>',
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
      location: 'North yard', owner: 'Site manager',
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
          '<p class="lede">A register of risks with their likelihood and impact. The priority is calculated from the two scores, never typed.</p>' +
        '</div><div class="actions">' +
          (set.example ? '<span class="chip">Example register</span>' : '<span class="chip ok">Live register</span>') +
          '<a class="btn btn-accent" href="#/risk/new">' + icon('i-alert') + 'New risk</a>' +
          '<a class="btn btn-ghost" href="#/dashboard">' + icon('i-chart') + 'Dashboard</a></div></div>' +

        '<section class="card heatmap-card"><div class="card-head"><div><h2>Risk heat map</h2>' +
          '<div class="sub">Every risk on one grid. Click a cell to filter the register; print it on its own for a report.</div></div>' +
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
            : '<div class="card-body"><p class="muted small">No risk has been resolved yet.</p></div>') +
        '</section>' +

        '<section class="card"><div class="card-head"><div><h2>Risk records</h2>' +
          '<div class="sub">Each record carries its mitigations, its action owner and the incident it came from</div></div></div>' +
          '<div class="card-body">' + records + '</div></section>' +

        '<section class="card"><div class="card-head"><div><h2>Scoring scales</h2>' +
          '<div class="sub">Plain language, so two people score the same thing the same way</div></div></div>' +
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
      { id: 'location', label: 'Site', type: 'location', required: true,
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
        '<p class="lede">Record a risk, score it, and see its priority before anything is saved.</p>' +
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
          '<div class="sub">Shown before saving, so the score is never a surprise</div></div></div>' +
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
      '<th>Ref</th><th>Risk</th><th>Category</th><th>Site</th><th>Owner</th>' +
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
          '<button class="btn" data-action="risk-report-pdf">Download PDF</button>' +
          '<button class="btn btn-ghost" data-action="risk-report-docx">Download Word</button>' +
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
    var today = new Date().toISOString().slice(0, 10);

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
    var now = new Date(), months = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        label: d.toLocaleString('en-US', { month: 'short' }), count: 0 });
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
          '<p class="lede">The register at a glance: bands, categories, status, places, trends, and what is overdue.</p></div>' +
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
          '<div class="sub">Risks raised per month, last 12 months</div></div></div>' +
          '<div class="card-body"><div class="cols">' + trend + '</div>' +
          '<div class="col-labels">' + months.map(function (m) { return '<span>' + esc(m.label.charAt(0)) + '</span>'; }).join('') + '</div>' +
          '</div></section>' +

        '<section class="card heatmap-card"><div class="card-head"><div><h2>Heat map</h2>' +
          '<div class="sub">Current risks only; click a cell to open it in the register</div></div>' +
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

  /* Keys Management lives in assets/keys.js: the client's own field list, and counts
     worked out from the register rather than typed. This is only the door to it. */
  function viewKeys() {
    if (window.SMAO_KEYS) return window.SMAO_KEYS.view();
    return { title: 'Keys Management', html: '<section class="card"><div class="card-body">'
      + '<p>The key register could not load.</p></div></section>' };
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
      html: '<div class="page-head"><div><p class="eyebrow">Settings</p><h1>Sites</h1>' +
          '<p class="lede">These are the buildings and properties the workspace covers. Every form that records a place uses this one list, ' +
          'so the same site is never spelled two ways. A retired site stays on old records but leaves the dropdowns.</p></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Add a site</h2>' +
          '<div class="sub">Only an admin can change this list</div></div>' +
          '<div class="right"><span class="chip">Not saved yet</span></div></div>' +
          '<div class="card-body"><div class="loc-add">' +
            '<input class="inp" id="loc-new" placeholder="Building or property name, for example “National Sky”" aria-label="New site name">' +
            '<button class="btn btn-accent" data-action="loc-add">Add site</button>' +
          '</div></div></section>' +
        '<section class="card"><div class="card-head"><div><h2>Sites</h2>' +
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
      { href: '#/locations', nav: 'locations', icon: 'i-home', title: 'Sites',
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
        desc: 'Every incident in one table: reference, type, title, date and time, site, status, who reported it and the officer, with the totals underneath.',
        chip: '<span class="chip">' + INCIDENT_TYPES.length + ' types</span>' },
      { href: '#/reports/turnover', nav: 'turnover', icon: 'i-chart', title: 'Monthly turnover',
        desc: 'Month by month from the manpower register: who resigned, the average headcount, and the rate between them.',
        chip: '<span class="chip ok">' + ((window.SMAO_HR && window.SMAO_HR.turnover) ? (window.SMAO_HR.turnover().rate).toFixed(1) + '%' : '—') + '</span>' },
      { href: '#/reports/monthly', nav: 'monthly', icon: 'i-chart', title: 'Monthly incidents',
        desc: 'Pick a year and a month in a dialog box, then the report for that month only, with its own totals.',
        chip: '<span class="chip">Month by month</span>' }
    ];
    tiles = tiles.filter(function (t) { return canSee(t.nav); });
    var tilesHtml = tiles.map(function (t) {
      return '<a class="tile" href="' + t.href + '">' +
        '<span class="tile-icon">' + icon(t.icon) + '</span>' +
        '<div style="min-width:0">' +
          '<h3>' + esc(t.title) + '</h3>' +
          '<p>' + esc(t.desc) + '</p>' +
          '<div class="tile-foot">' + t.chip + '</div>' +
        '</div>' +
        '<span class="go">' + icon('i-back') + '</span></a>';
    }).join('');

    var recent = rows.slice(0, 5);
    var recentTable = recent.length
      ? '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        recent.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here once the field lists are agreed and saving is switched on.');

    return {
      title: 'Home',
      html:
        '<section class="hero">' +
          '<h1>' + esc(CONFIG.appName) + '</h1>' +
          '<p>Security incident reporting, live statistics and formal reports in one place. ' +
          'Every section of the workspace opens from a button below.</p>' +
          '<div class="hero-meta">' +
            '<span class="chip ok"><span class="dot"></span>' + INCIDENT_TYPES.length + ' incident forms ready</span>' +
            '<span class="chip ok">Database ready · Frankfurt</span>' +
          '</div>' +
        '</section>' +
        '<div class="page-head"><div><h1>Sections</h1>' +
          '<p class="lede">Choose a section to begin.</p></div>' +
          '<div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="tiles">' + tilesHtml + '</div>' +
        '<div class="two-col">' +
          '<section class="card">' +
            '<div class="card-head"><div><h2>Recent incidents</h2>' +
              '<div class="sub">Newest five records in the workspace</div></div>' +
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
    var cards = INCIDENT_TYPES.map(function (t) {
      var count = rows.filter(function (r) { return r.type === t.id; }).length;
      var hasFields = !!FORM_SCHEMA[t.id];
      return '<article class="form-card fc-' + t.cls + '">' +
        '<div class="fc-top">' +
          '<div class="fc-icon">' + icon(t.icon) + '</div>' +
          '<h3>' + esc(t.name) + '</h3>' +
          '<p>' + esc(t.blurb) + '</p>' +
        '</div>' +
        '<div class="fc-body">' +
          '<div class="tile-foot">' + (hasFields
            ? '<span class="chip ok">Form ready</span>' +
              (t.sensitive ? '<span class="chip pending">Restricted</span>' : '') +
              '<span class="field-count">' + countFields(FORM_SCHEMA[t.id]) + ' fields · ' + FORM_SCHEMA[t.id].length + ' sections</span>'
            : '<span class="chip pending">Fields pending</span>' +
              '<span class="field-count">No fields defined</span>') + '</div>' +
        '</div>' +
        '<div class="fc-foot">' +
          '<a class="btn btn-primary btn-sm" href="#/incidents/new/' + t.id + '">Open form</a>' +
          '<button class="btn btn-sm btn-ghost" data-action="blank-pdf" data-type="' + t.id + '">Blank PDF</button>' +
          '<span class="field-count">' + count + ' recorded</span>' +
        '</div>' +
      '</article>';
    }).join('');

    var table = rows.length
      ? '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here once the field lists are agreed and saving is switched on.');

    return {
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Section one</p>' +
          '<h1>Security incident report</h1>' +
          '<p class="lede">' + INCIDENT_TYPES.length + ' incident forms, each with its own field list. Every record they hold ' +
            'feeds the dashboard and both reports.</p>' +
        '</div><div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="notice">' + icon('i-file') +
          '<div><strong>All ' + INCIDENT_TYPES.length + ' forms carry a field list</strong>' +
          '<p>' + INCIDENT_TYPES.map(function (t) { return t.name; }).join(', ') +
          '. Every form now saves to the database: fill it in and press Save this report. The Security Manager sees every saved report; a Deputy sees his own.</p></div></div>' +
        '<div class="form-grid">' + cards + '</div>' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>All incidents</h2>' +
            '<div class="sub">Every record in the workspace</div></div>' +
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
    var people = [['Name', 'p-name'], ['Title', 'p-title'], ['Department', 'p-dept'], ['Mobile', 'p-mobile']]
      .map(function (f) {
        return '<div class="fld"><label class="f-lbl" for="' + f[1] + '">' + f[0] + '</label>' +
          '<input class="inp" id="' + f[1] + '" type="text" autocomplete="off"></div>';
      }).join('');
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
          '<p>' + esc(p.blurb) + '</p>' +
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
    return '<div class="notice ok">' + icon('i-check') +
      '<div><strong>' + esc(last.prefix + '-' + ('000' + last.serial).slice(-4)) + ' is the last one signed</strong>' +
      '<p>' + esc(last.holder || 'No holder recorded') + ' · signed by ' + esc(last.signed_by || '—') +
      ' on ' + esc(fmtStamp(last.signed_at)) + '. The next one takes the following number.</p></div></div>';
  }

  function permRegister() {
    if (!DB.perms.length) {
      return '<section class="card"><div class="card-head"><div><h2>Issued permissions</h2>' +
        '<div class="sub">Nothing signed yet</div></div><div class="right"><span class="chip ok">From the database</span></div></div>' +
        '<div class="card-body"><p class="small muted">A permission appears here the moment it is signed and saved. ' +
        'Each one keeps its serial, who signed it and when.</p></div></section>';
    }
    return '<section class="card"><div class="card-head"><div><h2>Issued permissions</h2>' +
      '<div class="sub">' + DB.perms.length + (DB.perms.length === 1 ? ' permission' : ' permissions') + ' in the register</div></div>' +
      '<div class="right"><span class="chip ok">From the database</span></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Serial</th><th>Kind</th><th>Holder</th><th>Signed by</th><th>Signed</th></tr></thead><tbody>' +
      DB.perms.slice(0, 40).map(function (r) {
        return '<tr><td class="mono">' + esc((r.prefix || '') + '-' + ('000' + r.serial).slice(-4)) + '</td>' +
          '<td>' + esc((PERMS[r.kind] && PERMS[r.kind].short) || r.kind) + '</td>' +
          '<td>' + esc(r.holder || '—') + '</td>' +
          '<td>' + esc(r.signed_by || '—') + '</td>' +
          '<td class="muted">' + esc(fmtStamp(r.signed_at)) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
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
          (CONFIG.db.writesEnabled ? '<button class="btn btn-accent" data-action="perm-save" data-perm="' + p.id + '">' + icon('i-check') + 'Sign and save</button>' : '') +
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
      actions: ''
    };
  }

  function viewForm(params) {
    var t = typeOf(params[1]);
    crumbsFor(['Security incident report', t.name]);
    var schema = FORM_SCHEMA[t.id];
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Security incident report</p>' +
        '<h1>' + esc(t.name) + '</h1>' +
        '<p class="lede">' + esc(t.blurb) + '</p>' +
      '</div><div class="actions">' +
        (CONFIG.db.writesEnabled ? '<button class="btn btn-accent" data-action="incident-save" data-type="' + t.id + '">' + icon('i-check') + 'Save this report</button>' : '') +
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
            '<div class="sub">Populated from the incident template</div></div>' +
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
        '<div class="notice info">' + icon('i-report') +
          '<div><strong>Fields in place: ' + countFields(schema) + ' across ' + schema.length + ' sections</strong>' +
          '<p>The database is ready and closed to anyone without a staff role, but saving stays disabled until the field lists are agreed and sign-in is added, so nothing typed here is stored. ' +
          'The field list is the one you approved; tell me if any label or option needs changing.</p></div></div>' +
        '<div class="form-body" data-form="' + t.id + '">' + renderForm(t, schema) + '</div>' +
        '<div class="form-actions">' +
          '<button class="btn btn-accent" disabled aria-disabled="true" title="Disabled until the field lists are agreed">' + icon('i-report') + 'Save incident</button>' +
          '<button class="btn" data-action="validate">Review fields</button>' +
          '<button class="btn" data-action="blank-pdf" data-type="' + t.id + '">' + icon('i-print') + 'Blank form (PDF)</button>' +
        (WORD_READY.indexOf(t.id) >= 0
          ? '<button class="btn btn-ghost" data-action="form-docx" data-type="' + t.id + '">Blank form (Word)</button>' : '') +
          '<a class="btn btn-ghost" href="#/incidents">Cancel</a>' +
          '<span class="form-count" id="form-count"></span>' +
        '</div>',
      actions: '',
      after: function () { syncConditions(); validateAll(false); updateCounters(); }
    };
  }

  function countFields(schema) {
    return schema.reduce(function (n, sec) { return n + sec.fields.length; }, 0);
  }

  function renderForm(t, schema) {
    touchedFields = {};
    var ref = t.code + '-' + new Date().getFullYear() + '-0001';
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
    var when = f.when ? ' data-when="' + f.when.field + ':' + f.when.is + '"' : '';
    var control = '', group = false;
    switch (f.type) {
      case 'auto':
        control = '<div class="inp auto" id="' + id + '">' + esc(f.value || ref) + '</div>';
        break;
      case 'text':
        control = '<input class="inp" type="text" autocomplete="off"' + attrs + '>';
        break;
      case 'date':
        control = '<input class="inp" type="date"' + attrs + '>';
        break;
      case 'datetime':
        control = '<input class="inp" type="datetime-local"' + attrs + '>';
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
          '<span class="small muted">Upload opens when saving is switched on</span></div>';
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
    return fieldValue(f.when.field) === f.when.is;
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
    Array.prototype.forEach.call(document.querySelectorAll('[data-when]'), function (el) {
      var parts = el.getAttribute('data-when').split(':');
      el.hidden = fieldValue(parts[0]) !== parts[1];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sec-when]'), function (el) {
      var parts = el.getAttribute('data-sec-when').split(':');
      el.hidden = fieldValue(parts[0]) !== parts[1];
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

  function viewAllIncidents() {
    var rows = records();
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Security incident report</p>' +
        '<h1>All incidents</h1>' +
        '<p class="lede">Every incident, newest first: status, incident code and title. A deputy sees the reports he made; the Security Manager sees all of them.</p>' +
      '</div><div class="actions"><a class="btn btn-ghost" href="#/incidents">' + icon('i-back') + 'All forms</a></div></div>';

    if (!rows.length) {
      return { title: 'All incidents',
        html: head + emptyState('No incidents yet',
          'Reports appear here the moment a deputy submits one. Nothing has been submitted yet.', 'i-report'),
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
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + esc(r.title || 'Untitled incident') + '</td>' +
            '<td class="muted">' + esc(fmtDate(r.created_at)) + '</td>' +
            '<td class="right"><a class="btn btn-sm btn-ghost" href="#/reports/individual" data-action="open-report" data-ref="' + esc(r.id) + '">Read it</a> ' +
            '<button class="btn btn-sm btn-accent" data-action="incident-close" data-id="' + esc(r.dbId) + '">Close it</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="card-foot"><span class="small muted">Closing a report marks it reviewed. Only the Security Manager closes a report.</span></div></section>'
      : '';

    var body = '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Status</th><th>Incident code</th><th>Incident title</th><th></th>' +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + statusChip(r.status) + '</td>' +
          '<td class="mono">' + esc(r.id) + '</td>' +
          '<td>' + esc(r.title || 'Untitled incident') + '</td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/reports/individual"' +
            ' data-action="open-report" data-ref="' + esc(r.id) + '">Open report</a></td></tr>';
      }).join('') + '</tbody></table></div>';

    return { title: 'All incidents',
      html: head + queue + '<section class="card"><div class="card-head"><div><h2>Incidents</h2>' +
        '<div class="sub">' + rows.length + (rows.length === 1 ? ' incident' : ' incidents') + ' · newest first</div></div></div>' +
        body + '</section>',
      actions: '' };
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
    if (!hr || !hr.staff || !hr.dayCode || !hr.codes) return null;
    var now = new Date();
    var year = hr.year || now.getFullYear();
    var sameYear = now.getFullYear() === year;
    var month = sameYear ? now.getMonth() : 11;
    var day = sameYear ? now.getDate() : new Date(year, 11, 31).getDate();
    var counts = {};
    hr.codes.forEach(function (c) { counts[c.code] = 0; });
    var onRoll = 0;
    hr.staff.forEach(function (p, i) {
      if (hr.onRoll && !hr.onRoll(p, month, day)) return;
      onRoll += 1;
      var c = hr.dayCode(i, month, day);
      counts[c] = (counts[c] || 0) + 1;
    });
    return {
      counts: counts,
      onRoll: onRoll,
      label: new Date(year, month, day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    };
  }

  /* One block per sector: a heading, where the figures come from, the way into
     the section, and a short table or a strip of counts. */
  function dashCard(o) {
    var links = (o.links || []).map(function (l) {
      return '<a class="btn btn-sm btn-ghost" href="' + l[1] + '">' + esc(l[0]) + '</a>';
    }).join(' ');
    return '<section class="card"><div class="card-head"><div><h2>' + esc(o.title) + '</h2>' +
      '<div class="sub">' + o.sub + '</div></div><div class="right">' + (o.chip || '') + links + '</div></div>' +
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

    /* Manpower */
    var hr = window.SMAO_HR || {};
    var staff = hr.staff || [];
    var staffActive = staff.filter(function (p) { return !p.resigned; }).length;

    /* Keys: every figure is summed from the register, none is typed. */
    var keyReg = (window.SMAO_KEYS && window.SMAO_KEYS.records) ? window.SMAO_KEYS.records : [];
    var kTotal = 0, kDeliv = 0, kLost = 0, kBroken = 0, kStock = 0;
    keyReg.forEach(function (r) {
      kTotal += r.total || 0; kDeliv += r.delivered || 0; kLost += r.lost || 0; kBroken += r.broken || 0;
      kStock += (window.SMAO_KEYS && window.SMAO_KEYS.stockOf) ? window.SMAO_KEYS.stockOf(r) : 0;
    });

    /* Sites, risk, accounts */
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
    var browserChip = '<span class="chip">This browser</span>';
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
      title: 'Manpower',
      sub: 'The people on the register',
      chip: builtChip,
      links: [['Open', '#/manpower']],
      body: dashStrip([['People', staff.length], ['Active', staffActive],
          ['Archived', staff.length - staffActive]]) +
        '<p class="small muted" style="margin:10px 0 0">A person who resigns leaves the active list and stays on the archived one.</p>'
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
      links: [['Report', '#/reports/turnover'], ['Manpower', '#/manpower']],
      body: dashStrip([['This month', tOne(tNow.rate) + '%'], ['Resigned', tNow.left], ['Average headcount', tNow.avg.toFixed(1)]]) +
        '<div class="tv-chart">' + tBars + '</div>' +
        '<p class="small muted" style="margin:8px 0 0">Resigned in the month ÷ average headcount × 100. ' +
        'Counted from the manpower register, month by month for the last twelve.</p>'
    });

    var attCard = dashCard({
      title: 'Attendance',
      sub: att ? 'Counted for ' + esc(att.label) : 'The sheet did not load',
      chip: builtChip,
      links: [['Open', '#/attendance']],
      body: att
        ? dashStrip(hr.codes.map(function (c) { return [c.code + ' ' + c.label, att.counts[c.code] || 0]; })) +
          '<p class="small muted" style="margin:10px 0 0">' + att.onRoll +
          ' people on roll. Counted from the same sheet the Attendance section draws, code by code.</p>'
        : '<p class="small muted">The attendance sheet could not load.</p>'
    });

    var keyCard = dashCard({
      title: 'Keys Management',
      sub: 'The key register',
      chip: builtChip,
      links: [['Open', '#/keys']],
      body: dashStrip([['Records', keyReg.length], ['Total keys', kTotal], ['Delivered', kDeliv],
          ['Lost', kLost], ['Broken', kBroken], ['In stock', kStock]]) +
        '<p class="small muted" style="margin:10px 0 0">Stock is what is left once the delivered, lost and broken keys come off the total.</p>'
    });

    var siteCard = dashCard({
      title: 'Sites',
      sub: 'The buildings and properties the workspace covers',
      chip: builtChip,
      links: [['Open', '#/locations']],
      body: dashStrip([['Active sites', sitesActive], ['Retired', siteList.length - sitesActive]]) +
        '<p class="small muted" style="margin:10px 0 0">A retired site stays on old records and leaves the dropdowns.</p>'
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
          'The counts above are worked out from the records themselves. They stay at zero until incidents are recorded, which needs the database switched on.');

    return {
      title: 'Dashboard',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Overview</p>' +
          '<h1>General dashboard</h1>' +
          '<p class="lede">Every sector in one screen: what each one holds and where it stands. Each block opens its own section.</p>' +
          '<div class="demo-note small muted"><strong>What these figures are.</strong> ' +
            'Every figure here is counted from the database and shared by everyone signed in: a record saved on one device shows on every other, ' +
            'and a count moves the moment a record is added, edited or deleted. Permission counts are split by type, and each type keeps its own running serial.</div>' +
        '</div><div class="actions">' + previewChip() + previewToggle() +
          '<a class="btn" href="#/reports/statistical">' + icon('i-chart') + 'Statistical report</a></div></div>' +

        '<div class="kpis">' +
          kpi('Incidents recorded', s.total, s.byStatus.pending + ' pending · ' + s.byStatus.closed + ' closed',
              s.total ? Math.round(s.byStatus.closed / s.total * 100) : 0) +
          kpi('Permissions issued', permIssued, permRows.length + ' types · counted from the database', 100) +
          kpi('People on site', staff.length, staffActive + ' active · ' + (staff.length - staffActive) + ' archived',
              staff.length ? Math.round(staffActive / staff.length * 100) : 0) +
          kpi('Keys in stock', kStock, kTotal + ' keys in the register', kTotal ? Math.round(kStock / kTotal * 100) : 0) +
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
          '<div class="card-head"><div><h2>Recent incidents</h2>' +
            '<div class="sub">Newest eight records</div></div>' +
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
          '<p class="lede">One incident as a formal report. Print it or save it as a PDF from the print dialog.</p>' +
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
          '<button class="btn" data-action="export-incident" data-kind="pdf">Download PDF</button>' +
          '<button class="btn" data-action="export-incident" data-kind="docx">Download Word (.docx)</button>' +
        '</div>' +
        '<p class="small muted no-print" style="margin:-6px 0 14px">The PDF and Word downloads carry the sample record THF-2026-0007 until saving is switched on; after that each incident exports its own file.</p>' +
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

  function reportSheet(rec, docType) {
    var t = rec ? typeOf(rec.type) : null;
    var body = rec
      ? '<div class="sheet-placeholder">Incident detail is written here from the form fields once the incident template is analysed and its fields are agreed.</div>'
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
  var REPORT_COLS = ['Reference', 'Type', 'Title', 'Date and time', 'Site', 'Status',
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
      var y = String(d.getFullYear());
      if (years.indexOf(y) === -1) years.push(y);
    });
    if (!years.length) years.push(String(new Date().getFullYear()));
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
        '<p class="small muted">The report is only built after you confirm. Nothing is read before that.</p>' +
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

  /* Monthly turnover: one row per month, counted from the manpower register. */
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
      ? '<p class="small muted">No resignations were recorded in these twelve months, so every rate reads 0.0%.</p>'
      : '<p class="small muted">Resigned ÷ average headcount × 100, month by month. A person counts only when they are marked resigned with a leaving date in that month.</p>';

    return {
      title: 'Monthly turnover',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Monthly turnover</h1>' +
          '<p class="lede">The manpower register month by month: who resigned, the average headcount, and the rate that comes from the two.</p>' +
        '</div><div class="actions">' +
          '<button class="btn" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
          '<button class="btn btn-ghost" data-action="turnover-word">Word</button></div></div>' +
        '<article class="report-sheet wide">' +
          reportSheetHead('Monthly turnover', rows.length + ' months') +
          '<div class="sheet-body">' +
            '<div class="sheet-sample">Sample data — not saved</div>' +
            '<h2 class="sheet-h">TURNOVER, MONTH BY MONTH</h2>' + table + note +
          '</div>' +
          reportSheetFoot('Manpower register') +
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
      return !isNaN(d) && String(d.getFullYear()) === monthPick.year && d.getMonth() === monthIdx;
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
          '<p class="lede">One month at a time: pick the year and the month first, then confirm, and the report is built for that month only.</p></div>' +
          '<div class="actions">' + previewChip() +
            (chosen ? '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
              '<button class="btn" data-action="report-word" data-report="month">Word</button>' : '') +
            '<button class="btn' + (chosen ? ' btn-ghost' : ' btn-accent') + '" data-action="month-open">' +
              (chosen ? 'Change the month' : 'Choose the month') + '</button>' +
            previewToggle() + '</div></div>' +
        (chosen ? '' : '<section class="card"><div class="card-head"><div><h2>Nothing extracted yet</h2>' +
          '<div class="sub">The month is chosen first, in a dialog box</div></div></div>' +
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
          '<p class="lede">Aggregate figures for the selected period, ready to print or save as PDF.</p>' +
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
              sm('Open', String(s.byStatus.open)) +
              sm('Closed', String(s.byStatus.closed)) +
              sm('In review', String(s.byStatus.in_review)) +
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
        '<h1>Monthly turnover</h1><div class="sub">Manpower register · ' + trows.length + ' months</div>' +
        '<table><thead><tr><th>Month</th><th class="num">Resigned</th><th class="num">Average headcount</th><th class="num">Turnover</th></tr></thead><tbody>' +
        trows.map(function (r) {
          return '<tr><td>' + esc(r.label) + '</td><td class="num">' + r.left + '</td><td class="num">' +
            r.avg.toFixed(1) + '</td><td class="num">' + one(r.rate) + '%</td></tr>';
        }).join('') +
        '<tr><td><strong>All twelve months</strong></td><td class="num"><strong>' + tLeft + '</strong></td><td class="num"><strong>' +
          tAvg.toFixed(1) + '</strong></td><td class="num"><strong>' + one(tRate) + '%</strong></td></tr></tbody></table>' +
        '<div class="foot">Resigned ÷ average headcount × 100. Only a person marked resigned, with a leaving date in the month, counts.</div>',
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
    if (action === 'export-incident') { downloadIncidentExport(el.getAttribute('data-kind')); }
    if (action === 'risk-report-pdf') {
      var goPdf = function () {
        var b64 = (window.SMAO_PDF || {}).riskreport;
        if (b64) saveBlob(b64Bytes(b64), 'risk-report.pdf', 'application/pdf');
      };
      if ((window.SMAO_PDF || {}).riskreport) goPdf(); else loadScript('reports/pdf-risk.js', goPdf);
    }
    if (action === 'risk-report-docx') {
      var goDoc = function () {
        if (window.SMAO_EXPORT_DOCX_RISK) saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_RISK), 'risk-report.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      };
      if (window.SMAO_EXPORT_DOCX_RISK) goDoc(); else loadScript('reports/docx-risk-data.js', goDoc);
    }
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
        location.replace('#/');
        route();
        /* The incidents and the permissions live in the database. */
        Promise.all([DB.load(), DB.loadPermissions(), DB.loadPeople(), DB.loadAttendance(), DB.loadKeys(), DB.loadLocations(), DB.loadRisks(), DB.loadSerials()]).then(function () { route(); });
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
      ACCOUNTS.push({ id: 'acc-' + Date.now(), name: nm, username: login.toLowerCase(),
        role: roleEl ? roleEl.value : 'deputy_security_manager', privileges: ticks });
      route();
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
        purpose: [val('p-title'), val('p-dept')].filter(Boolean).join(' · '),
        status: 'signed',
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
    if (action === 'incident-close') {
      var cid = el.getAttribute('data-id');
      DB.setStatus(cid, 'closed').then(function () { return DB.load(); }).then(function () { route(); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (action === 'incident-save') {
      var st = typeOf(el.getAttribute('data-type'));
      var schema2 = FORM_SCHEMA[st.id] || [];
      var payload = { type: st.id, status: 'submitted', data: {} };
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
      if (msg) { msg.textContent = 'Saving…'; msg.hidden = false; }
      DB.createIncident(payload).then(function () {
        return DB.load();
      }).then(function () {
        location.hash = '#/incidents/all';
        route();
        var box = document.getElementById('save-msg');
        if (box) { box.textContent = 'Saved to the database.'; box.hidden = false; }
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
  window.SMAO = { config: CONFIG, types: INCIDENT_TYPES, formSchema: FORM_SCHEMA, store: Store, db: DB, auth: AUTH };

  /* The incidents come from the database now, so the first render waits for
     them; if the read fails the app still opens and says so. */
  route();
  if (CONFIG.db.mode === 'supabase' && AUTH.session()) {
    Promise.all([DB.load(), DB.loadPermissions(), DB.loadPeople(), DB.loadAttendance(), DB.loadKeys(), DB.loadLocations(), DB.loadRisks(), DB.loadSerials()]).then(function () { route(); });
  }
})();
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
      icon: 'i-alert',    blurb: 'Any vehicle with an object or with another vehicle: what was involved, the damage, the injuries and what was reported.' }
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
        { id: 'site', label: 'Site', type: 'location', required: true,
        hint: 'The building or property' },
        { id: 'area_type', label: 'Area type', type: 'select', required: true,
          options: ['Office', 'Store', 'Car park', 'Site'] }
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
          hint: 'Photo and document upload opens when saving is switched on' }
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
      { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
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
        hint: 'Photo and document upload opens when saving is switched on' }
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
      { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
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
      { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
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

  var FORM_SCHEMA = { theft: THEFT_SCHEMA, sabotage: null, fire: null, risk: null,
                      harassment: HARASSMENT_SCHEMA, violence: VIOLENCE_SCHEMA, injury: INJURY_SCHEMA,
                      collision: COLLISION_SCHEMA };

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
      { id: 'site', label: 'Site', type: 'location', required: true,
        hint: 'The building or property' },
      { id: 'area_type', label: 'Area type', type: 'select', required: true,
        options: ['Office', 'Store', 'Car park', 'Site'] }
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
        hint: 'Photo and document upload opens when saving is switched on' }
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
        { id: 'site', label: 'Site', type: 'location', required: true, hint: 'The building or property' },
        { id: 'area_type', label: 'Area type', type: 'select', required: true,
          options: ['Office', 'Store', 'Car park', 'Site'] }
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
          hint: 'Photo and document upload opens when saving is switched on' }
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
    load: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) { DB.loaded = true; return Promise.resolve([]); }
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('incidents?select=*&order=reported_at.desc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) {
        if (!r.ok) throw new Error('refused ' + r.status);
        return r.json();
      }).then(function (rows) {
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
        created_at: r.reported_at, site: r.site, location: r.location,
        narrative: d.narrative || r.summary || '',
        fields: d, total_value: r.total_value
      };
    },
    risks: [],
    loadRisks: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('risks?select=*&order=id.asc&limit=1000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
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
        return window.fetch(DB.url('locations?select=*&order=name.asc&limit=500'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        DB.locs = rows; return rows;
      }).catch(function () { DB.locs = []; return []; });
    },
    createLocation: function (name) {
      var sess = AUTH.session();
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to add a site.'));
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
      if (!sess || !sess.token) return Promise.reject(new Error('Sign in again to change a site.'));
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
        return window.fetch(DB.url('keys_register?select=*&order=id.asc&limit=2000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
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
    loadAttendance: function (year) {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve({});
      var y = year || new Date().getFullYear();
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('attendance_days?select=person_code,day,code&day=gte.' + y + '-01-01&day=lte.' + y + '-12-31&limit=50000'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        var map = {};
        rows.forEach(function (r) { map[r.person_code + '|' + r.day] = r.code; });
        DB.att = map;
        return map;
      }).catch(function () { DB.att = {}; return {}; });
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
    loadPermissions: function () {
      var sess = AUTH.session();
      if (CONFIG.db.mode !== 'supabase' || !sess || !sess.token) return Promise.resolve([]);
      return AUTH.fresh().then(function (s2) {
        return window.fetch(DB.url('permissions?select=*&order=serial.desc&limit=500'), { headers: DB.h(s2) });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        DB.perms = rows; return rows;
      }).catch(function () { DB.perms = []; return []; });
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

  function typeOf(id) {
    return INCIDENT_TYPES.filter(function (t) { return t.id === id; })[0] || null;
  }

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
    var monthKeys = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
                       label: d.toLocaleString('en-US', { month: 'short' }), count: 0 });
    }
    var cutoff = new Date(now.getTime() - 30 * 864e5);
    rows.forEach(function (r) {
      if (s.byType[r.type] !== undefined) s.byType[r.type] += 1;
      if (s.byStatus[r.status] !== undefined) s.byStatus[r.status] += 1;
      var d = new Date(r.created_at);
      if (isNaN(d)) return;
      var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      var m = monthKeys.filter(function (x) { return x.key === k; })[0];
      if (m) m.count += 1;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) s.thisMonth += 1;
      if (d >= cutoff) s.last30 += 1;
    });
    s.months = monthKeys;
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
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function fmtStamp(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
           ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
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
    { re: /^\/incidents\/new\/([a-z]+)$/, view: viewForm, nav: 'incidents', title: 'Incident form',
      crumb: ['Security incident report', 'Form'] },
    { re: /^\/incidents\/all$/,     view: viewAllIncidents, nav: 'incidents',  title: 'All incidents',
      crumb: ['Security incident report', 'All incidents'] },
    { re: /^\/login$/,             view: viewLogin,       nav: '',            title: 'Sign in',
      crumb: ['Sign in'] },
    { re: /^\/risk\/dashboard$/,    view: viewRiskDashboard, nav: 'risk',      title: 'Risk dashboard',
      crumb: ['Risk', 'Risk dashboard'] },
    { re: /^\/permissions$/,        view: viewPermissions, nav: 'permissions', title: 'Security permissions',
      crumb: ['Permissions'] },
    { re: /^\/permissions\/(entry|exit|labour|vehicle|in|out)$/, view: viewPermission, nav: 'permissions', title: 'Security permission',
      crumb: ['Permissions', 'Form'] },
    { re: /^\/locations$/,          view: viewLocations,   nav: 'locations',   title: 'Locations',
      crumb: ['Settings', 'Locations'] },
    { re: /^\/keys(\/.*)?$/,       view: viewKeys,        nav: 'keys',        title: 'Keys Management',
      crumb: ['Workspace', 'Keys Management'] },
    { re: /^\/reports\/inventory$/, view: viewKeys,        nav: 'inventory',   title: 'General inventory report',
      crumb: ['Reports', 'General inventory report'] },
    { re: /^\/attendance(\/\d{4}(\/\d{1,2})?)?$/, view: viewHR, nav: 'attendance', title: 'Attendance',
      crumb: ['Workspace', 'Attendance'] },
    { re: /^\/manpower(\/.*)?$/,    view: viewHR, nav: 'manpower',   title: 'Manpower',
      crumb: ['Workspace', 'Manpower'] },
    { re: /^\/reports\/risk$/,      view: viewRiskReport,  nav: 'riskreport',  title: 'Risk report',
      crumb: ['Reports', 'Risk report'] },
    { re: /^\/risk\/new$/,          view: viewRiskForm,    nav: 'risk',        title: 'New risk',
      crumb: ['Risk', 'New risk'] },
    { re: /^\/risk$/,               view: viewRisks,       nav: 'risk',        title: 'Risk Assessment',
      crumb: ['Risk', 'Risk Assessment'] },
    { re: /^\/hierarchy$/,          view: viewHierarchy,   nav: 'hierarchy',   title: 'Hierarchy',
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

  function downloadIncidentExport(kind) {
    var go = function () {
      if (kind === 'docx' && window.SMAO_EXPORT_DOCX) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX), 'THF-2026-0007.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      } else if (window.SMAO_EXPORT_PDF) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_PDF), 'THF-2026-0007.pdf', 'application/pdf');
      }
    };
    var ready = kind === 'docx' ? window.SMAO_EXPORT_DOCX : window.SMAO_EXPORT_PDF;
    if (ready) return go();
    loadScript(kind === 'docx' ? 'exports/docx-data.js' : 'exports/pdf-data.js', go);
  }

  /* --------------------------------------------------------------- sign in */

  /* Nothing in this app renders before a session exists. The check is here,
     in one place, so every route is behind it. */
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
      var want = String(username || '').trim().toLowerCase();
      var db = CONFIG.db;
      if (db.mode === 'supabase' && db.supabaseUrl) {
        return window.fetch(db.supabaseUrl + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: db.supabaseAnonKey },
          body: JSON.stringify({ email: want + '@smao.local', password: password })
        }).then(function (r) {
          if (r.status === 400 || r.status === 401) return null;
          if (!r.ok) throw new Error('offline');
          return r.json();
        }).then(function (j) {
          if (!j) return null;
          var uid = j.user && j.user.id;
          return window.fetch(db.supabaseUrl + '/rest/v1/profiles?select=username,full_name,role&id=eq.' + uid, {
            headers: { apikey: db.supabaseAnonKey, Authorization: 'Bearer ' + j.access_token }
          }).then(function (r2) { return r2.ok ? r2.json() : []; }).then(function (rows) {
            var p = (rows && rows[0]) || {};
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
          '<div class="who who-login"><span><b>Client</b> National Sky</span>'
            + '<span><b>Service provider</b> Musanda Security Services</span></div>' +
          '<h1>Sign in</h1>' +
          '<p class="lede">This application holds incident and risk records. Nothing opens until you sign in.</p>' +
          '<div class="login-form">' +
            '<div class="login-err" id="li-err" role="alert"></div>' +
            '<div class="fld"><label class="f-lbl" for="li-user">Username</label>' +
              '<input class="inp" id="li-user" type="text" autocomplete="username" autocapitalize="none"></div>' +
            '<div class="fld"><label class="f-lbl" for="li-pass">Password</label>' +
              '<input class="inp" id="li-pass" type="password" autocomplete="current-password"></div>' +
            '<button class="btn btn-accent login-btn" data-action="sign-in">Sign in</button>' +
          '</div>' +
          '<div class="login-foot">' +
            '<p class="small muted">Accounts are created by the Security Manager inside the app. ' +
            'No account is created here, and nothing is sent by email.</p>' +
            (AUTH.accounts().some(function (a) { return a.review; })
              ? '<p class="small demo-note">Review logins exist for the review only: <code>manager</code>, ' +
                '<code>deputy</code> and <code>admin</code>. They are removed once the review is finished.</p>'
              : '') +
          '</div>' +
        '</div></div>',
      actions: ''
    };
  }

  function route() {
    var path = (location.hash || '#/').replace(/^#/, '') || '/';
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
    document.getElementById('view').focus({ preventScroll: true });

    var crumbs = (lastCrumbExtra || match.crumb).slice();
    lastCrumbExtra = null;
    document.getElementById('crumbs').innerHTML = renderCrumbs(crumbs);
    var top = out.actions || '';
    if (session) {
      top += '<span class="user-chip"><span class="uc-name">' + esc(session.name) + '</span>' +
        '<span class="uc-role">' + esc(ROLE_LABEL[session.role] || session.role) + '</span>' +
        '<button class="btn btn-sm btn-ghost" data-action="sign-out">Sign out</button></span>';
    }
    document.getElementById('topbar-actions').innerHTML = top;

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
    admin: 'Administrator'
  };

  /* ------------------------------------------------------- what a role opens
     The menu is built from this, and route() refuses a section the role does not
     hold, so typing the URL does not get round it. */
  var SECTION_LABEL = {
    home: 'Home', incidents: 'Security incident report', locations: 'Sites', keys: 'Keys Management',
    permissions: 'Security permissions', risk: 'Risk Assessment', hierarchy: 'Hierarchy',
    users: 'Users & accounts', manpower: 'Manpower', attendance: 'Attendance', dashboard: 'Dashboard',
    inventory: 'General inventory report', riskreport: 'Risk report', individual: 'Individual report',
    statistical: 'Statistical report', allreports: 'All incident reports', monthly: 'Monthly incidents',
    turnover: 'Monthly turnover'
  };

  var ROLE_SECTIONS = {
    security_manager: '*',
    deputy_security_manager: ['home', 'incidents', 'locations', 'keys', 'permissions', 'risk', 'hierarchy',
      'manpower', 'dashboard', 'inventory', 'riskreport', 'individual', 'statistical', 'allreports',
      'monthly', 'turnover'],
    admin: ['home', 'permissions', 'manpower', 'attendance'],
    administrator: ['home', 'permissions', 'manpower', 'attendance']
  };

  function canSee(sec) {
    var s = AUTH.session();
    if (!s) return false;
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

  function team() {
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

  function hierEmpty(title, note) {
    return '<div class="org-card is-empty"><span class="org-txt"><span class="org-n">' + esc(title) + '</span>' +
      '<span class="org-r">' + esc(note) + '</span></span></div>';
  }

  function viewHierarchy() {
    function shown(a) { return !a.archived && !(hierHideExamples && a.example); }
    var managers = ACCOUNTS.filter(function (a) { return a.role === 'security_manager' && shown(a); });
    var deputies = ACCOUNTS.filter(function (a) { return a.role === 'deputy_security_manager' && shown(a); });
    var admins = ACCOUNTS.filter(function (a) { return a.role === 'administrator' && shown(a); });
    var examplesShown = ACCOUNTS.filter(function (a) { return a.example && !a.archived; }).length;
    var archived = ACCOUNTS.filter(function (a) { return !!a.archived; });

    var tree = '<div class="org-scroll"><div class="org2">' +
      '<div class="org2-label">Security Manager</div>' +
      '<div class="org2-level">' + (managers.length
        ? managers.map(function (a) { return hierNode(a, 'is-manager'); }).join('')
        : hierEmpty('No Security Manager yet', 'Add one on the Users & accounts screen')) + '</div>' +
      '<div class="org2-stem"></div>' +
      '<div class="org2-label">Deputy Security Managers · same level</div>' +
      '<div class="org2-level">' + (deputies.length
        ? deputies.map(function (a) { return hierNode(a, 'is-deputy'); }).join('')
        : hierEmpty('No Deputy Security Manager yet', 'Add one on the Users & accounts screen')) + '</div>' +
      '<div class="org2-stem"></div>' +
      '<div class="org2-label">Administrator · manpower and attendance</div>' +
      '<div class="org2-level">' + (admins.length
        ? admins.map(function (a) { return hierNode(a, 'is-admin'); }).join('')
        : hierEmpty('No Administrator yet', 'Add one on the Users & accounts screen')) + '</div>' +
    '</div></div>';

    var summary = managers.length + ' ' + (managers.length === 1 ? 'manager' : 'managers') + ' · ' +
      deputies.length + ' ' + (deputies.length === 1 ? 'deputy' : 'deputies') + ' · ' +
      admins.length + ' ' + (admins.length === 1 ? 'administrator' : 'administrators') +
      (archived.length ? ' · ' + archived.length + ' archived' : '');

    return {
      title: 'Hierarchy',
      html: '<div class="page-head"><div>' +
          '<p class="eyebrow">Team</p><h1>Hierarchy</h1>' +
          '<p class="lede">The reporting line as it stands today, drawn from the accounts themselves: the Security Manager at the top, ' +
          'every Deputy Security Manager on the same level under him, and the Administrator below, who keeps the manpower and attendance registers. ' +
          'Tap any box to open that account.</p>' +
        '</div><div class="actions"><a class="btn btn-ghost" href="#/users">' + icon('i-report') + 'Users &amp; accounts</a></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Reporting line</h2>' +
          '<div class="sub">' + esc(summary) + '</div></div>' +
          '<div class="right">' + (examplesShown
            ? '<button class="btn btn-sm btn-ghost" data-action="hier-examples">' +
              (hierHideExamples ? 'Show example accounts' : 'Hide example accounts') + '</button>'
            : '') +
            '<span class="chip ok">Built from the accounts</span></div></div>' +
          '<div class="card-body">' + tree + '</div>' +
          '<div class="card-foot"><span class="small muted">A role with nobody in it is shown plainly. The chart redraws as soon as an account is added, archived or its role changes. ' + (hierHideExamples ? 'Example accounts are hidden.' : 'Accounts marked as examples are sample rows, not people.') + '</span></div>' +
        '</section>' +
        (archived.length ? '<section class="card"><div class="card-head"><div><h2>Archived accounts</h2>' +
          '<div class="sub">Kept for the record, not in the reporting line</div></div></div>' +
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
    { id: 'manpower.view',    label: 'See the manpower register',   group: 'Manpower' },
    { id: 'manpower.edit',    label: 'Add and change people',       group: 'Manpower' },
    { id: 'attendance.view',  label: 'See attendance sheets',       group: 'Attendance' },
    { id: 'attendance.edit',  label: 'Enter and change attendance', group: 'Attendance' },
    { id: 'reports.view',     label: 'Open the reports',            group: 'Reports' },
    { id: 'reports.export',   label: 'Print and export documents',  group: 'Reports' },
    { id: 'sites.manage',     label: 'Manage the sites list',       group: 'Settings' },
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
    var rows = ACCOUNTS.map(function (a) {
      return '<tr><td><strong>' + esc(a.name) + '</strong></td>' +
        '<td class="mono">' + esc(a.username) + '</td>' +
        '<td>' + esc(ROLE_LABEL[a.role] || a.role) + '</td>' +
        '<td class="num muted">' + a.privileges.length + ' of ' + PRIVILEGES.length + '</td>' +
        '<td class="right"><a class="btn btn-sm btn-ghost" href="#/users/' + encodeURIComponent(a.id) + '">' +
          (canManage ? 'Privileges' : 'View') + '</a></td></tr>';
    }).join('');

    var createForm = '<section class="card"><div class="card-head"><div><h2>Create an account</h2>' +
        '<div class="sub">Only the Security Manager creates accounts and sets what each one can reach. ' +
          'The administrator keeps Manpower and Attendance and their reports, and reports to the Security Manager.</div></div>' +
        '<div class="right">' + (canManage ? '<span class="chip ok">Allowed</span>' : '<span class="chip">Security Manager only</span>') + '</div></div>' +
      '<div class="card-body"><div class="f-grid">' +
        '<div class="fld"><label class="f-lbl" for="u-name">Full name</label>' +
          '<input class="inp" id="u-name" type="text" placeholder="Hassan Ragab"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint">The username follows the name: H for Hassan, plus Ragab.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-login">Username</label>' +
          '<input class="inp" id="u-login" type="text" placeholder="Hragab" autocapitalize="none"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint" id="u-login-note">Case does not matter: Hragab and hragab are the same account.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-pass">Password</label>' +
          '<input class="inp" id="u-pass" type="password" autocomplete="new-password"' + (canManage ? '' : ' disabled') + '>' +
          '<p class="f-hint">8 characters or more, letters and digits.</p></div>' +
        '<div class="fld"><label class="f-lbl" for="u-role">Role</label><select class="inp" id="u-role"' + (canManage ? '' : ' disabled') + '>' +
          '<option value="deputy_security_manager">Deputy Security Manager</option>' +
          '<option value="security_manager">Security Manager</option>' +
          '<option value="administrator">Administrator</option></select></div>' +
      '</div>' +
      '<div class="priv-wrap"><div class="priv-title">Privileges for this account</div>' + privilegeList([], !canManage) + '</div>' +
      '<div class="u-err" id="u-err" role="alert"></div></div>' +
      '<div class="card-foot"><button class="btn btn-accent" data-action="account-create"' + (canManage ? '' : ' disabled') + '>Create the account</button>' +
      '<span class="small muted">Saved in this session only: accounts switch on with sign-in and the database.</span></div></section>';

    var matrix = '<section class="card"><div class="card-head"><div><h2>What each role can do</h2>' +
        '<div class="sub">Read from the same list the menu and the pages use, so it cannot drift</div></div>' +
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
        'signs and prints permissions, and has no attendance. The Administrator keeps attendance, permissions and manpower, ' +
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
          '<div class="right"><span class="chip pending">Session only until sign-in is on</span></div></div>' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th class="num">Privileges</th><th></th></tr></thead><tbody>' +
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
            '<span class="small muted">Saved in this session only.</span></div></div></section>',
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
      location: 'North yard', owner: 'Site manager',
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
          '<p class="lede">A register of risks with their likelihood and impact. The priority is calculated from the two scores, never typed.</p>' +
        '</div><div class="actions">' +
          (set.example ? '<span class="chip">Example register</span>' : '<span class="chip ok">Live register</span>') +
          '<a class="btn btn-accent" href="#/risk/new">' + icon('i-alert') + 'New risk</a>' +
          '<a class="btn btn-ghost" href="#/dashboard">' + icon('i-chart') + 'Dashboard</a></div></div>' +

        '<section class="card heatmap-card"><div class="card-head"><div><h2>Risk heat map</h2>' +
          '<div class="sub">Every risk on one grid. Click a cell to filter the register; print it on its own for a report.</div></div>' +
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
            : '<div class="card-body"><p class="muted small">No risk has been resolved yet.</p></div>') +
        '</section>' +

        '<section class="card"><div class="card-head"><div><h2>Risk records</h2>' +
          '<div class="sub">Each record carries its mitigations, its action owner and the incident it came from</div></div></div>' +
          '<div class="card-body">' + records + '</div></section>' +

        '<section class="card"><div class="card-head"><div><h2>Scoring scales</h2>' +
          '<div class="sub">Plain language, so two people score the same thing the same way</div></div></div>' +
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
      { id: 'location', label: 'Site', type: 'location', required: true,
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
        '<p class="lede">Record a risk, score it, and see its priority before anything is saved.</p>' +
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
          '<div class="sub">Shown before saving, so the score is never a surprise</div></div></div>' +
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
      '<th>Ref</th><th>Risk</th><th>Category</th><th>Site</th><th>Owner</th>' +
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
          '<button class="btn" data-action="risk-report-pdf">Download PDF</button>' +
          '<button class="btn btn-ghost" data-action="risk-report-docx">Download Word</button>' +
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
    var today = new Date().toISOString().slice(0, 10);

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
    var now = new Date(), months = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        label: d.toLocaleString('en-US', { month: 'short' }), count: 0 });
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
          '<p class="lede">The register at a glance: bands, categories, status, places, trends, and what is overdue.</p></div>' +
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
          '<div class="sub">Risks raised per month, last 12 months</div></div></div>' +
          '<div class="card-body"><div class="cols">' + trend + '</div>' +
          '<div class="col-labels">' + months.map(function (m) { return '<span>' + esc(m.label.charAt(0)) + '</span>'; }).join('') + '</div>' +
          '</div></section>' +

        '<section class="card heatmap-card"><div class="card-head"><div><h2>Heat map</h2>' +
          '<div class="sub">Current risks only; click a cell to open it in the register</div></div>' +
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

  /* Keys Management lives in assets/keys.js: the client's own field list, and counts
     worked out from the register rather than typed. This is only the door to it. */
  function viewKeys() {
    if (window.SMAO_KEYS) return window.SMAO_KEYS.view();
    return { title: 'Keys Management', html: '<section class="card"><div class="card-body">'
      + '<p>The key register could not load.</p></div></section>' };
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
      html: '<div class="page-head"><div><p class="eyebrow">Settings</p><h1>Sites</h1>' +
          '<p class="lede">These are the buildings and properties the workspace covers. Every form that records a place uses this one list, ' +
          'so the same site is never spelled two ways. A retired site stays on old records but leaves the dropdowns.</p></div></div>' +
        '<section class="card"><div class="card-head"><div><h2>Add a site</h2>' +
          '<div class="sub">Only an admin can change this list</div></div>' +
          '<div class="right"><span class="chip">Not saved yet</span></div></div>' +
          '<div class="card-body"><div class="loc-add">' +
            '<input class="inp" id="loc-new" placeholder="Building or property name, for example “National Sky”" aria-label="New site name">' +
            '<button class="btn btn-accent" data-action="loc-add">Add site</button>' +
          '</div></div></section>' +
        '<section class="card"><div class="card-head"><div><h2>Sites</h2>' +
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
      { href: '#/locations', nav: 'locations', icon: 'i-home', title: 'Sites',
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
        desc: 'Every incident in one table: reference, type, title, date and time, site, status, who reported it and the officer, with the totals underneath.',
        chip: '<span class="chip">' + INCIDENT_TYPES.length + ' types</span>' },
      { href: '#/reports/turnover', nav: 'turnover', icon: 'i-chart', title: 'Monthly turnover',
        desc: 'Month by month from the manpower register: who resigned, the average headcount, and the rate between them.',
        chip: '<span class="chip ok">' + ((window.SMAO_HR && window.SMAO_HR.turnover) ? (window.SMAO_HR.turnover().rate).toFixed(1) + '%' : '—') + '</span>' },
      { href: '#/reports/monthly', nav: 'monthly', icon: 'i-chart', title: 'Monthly incidents',
        desc: 'Pick a year and a month in a dialog box, then the report for that month only, with its own totals.',
        chip: '<span class="chip">Month by month</span>' }
    ];
    tiles = tiles.filter(function (t) { return canSee(t.nav); });
    var tilesHtml = tiles.map(function (t) {
      return '<a class="tile" href="' + t.href + '">' +
        '<span class="tile-icon">' + icon(t.icon) + '</span>' +
        '<div style="min-width:0">' +
          '<h3>' + esc(t.title) + '</h3>' +
          '<p>' + esc(t.desc) + '</p>' +
          '<div class="tile-foot">' + t.chip + '</div>' +
        '</div>' +
        '<span class="go">' + icon('i-back') + '</span></a>';
    }).join('');

    var recent = rows.slice(0, 5);
    var recentTable = recent.length
      ? '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        recent.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here once the field lists are agreed and saving is switched on.');

    return {
      title: 'Home',
      html:
        '<section class="hero">' +
          '<h1>' + esc(CONFIG.appName) + '</h1>' +
          '<p>Security incident reporting, live statistics and formal reports in one place. ' +
          'Every section of the workspace opens from a button below.</p>' +
          '<div class="hero-meta">' +
            '<span class="chip ok"><span class="dot"></span>' + INCIDENT_TYPES.length + ' incident forms ready</span>' +
            '<span class="chip ok">Database ready · Frankfurt</span>' +
          '</div>' +
        '</section>' +
        '<div class="page-head"><div><h1>Sections</h1>' +
          '<p class="lede">Choose a section to begin.</p></div>' +
          '<div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="tiles">' + tilesHtml + '</div>' +
        '<div class="two-col">' +
          '<section class="card">' +
            '<div class="card-head"><div><h2>Recent incidents</h2>' +
              '<div class="sub">Newest five records in the workspace</div></div>' +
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
    var cards = INCIDENT_TYPES.map(function (t) {
      var count = rows.filter(function (r) { return r.type === t.id; }).length;
      var hasFields = !!FORM_SCHEMA[t.id];
      return '<article class="form-card fc-' + t.cls + '">' +
        '<div class="fc-top">' +
          '<div class="fc-icon">' + icon(t.icon) + '</div>' +
          '<h3>' + esc(t.name) + '</h3>' +
          '<p>' + esc(t.blurb) + '</p>' +
        '</div>' +
        '<div class="fc-body">' +
          '<div class="tile-foot">' + (hasFields
            ? '<span class="chip ok">Form ready</span>' +
              (t.sensitive ? '<span class="chip pending">Restricted</span>' : '') +
              '<span class="field-count">' + countFields(FORM_SCHEMA[t.id]) + ' fields · ' + FORM_SCHEMA[t.id].length + ' sections</span>'
            : '<span class="chip pending">Fields pending</span>' +
              '<span class="field-count">No fields defined</span>') + '</div>' +
        '</div>' +
        '<div class="fc-foot">' +
          '<a class="btn btn-primary btn-sm" href="#/incidents/new/' + t.id + '">Open form</a>' +
          '<button class="btn btn-sm btn-ghost" data-action="blank-pdf" data-type="' + t.id + '">Blank PDF</button>' +
          '<span class="field-count">' + count + ' recorded</span>' +
        '</div>' +
      '</article>';
    }).join('');

    var table = rows.length
      ? '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here once the field lists are agreed and saving is switched on.');

    return {
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Section one</p>' +
          '<h1>Security incident report</h1>' +
          '<p class="lede">' + INCIDENT_TYPES.length + ' incident forms, each with its own field list. Every record they hold ' +
            'feeds the dashboard and both reports.</p>' +
        '</div><div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="notice">' + icon('i-file') +
          '<div><strong>All ' + INCIDENT_TYPES.length + ' forms carry a field list</strong>' +
          '<p>' + INCIDENT_TYPES.map(function (t) { return t.name; }).join(', ') +
          '. Every form now saves to the database: fill it in and press Save this report. The Security Manager sees every saved report; a Deputy sees his own.</p></div></div>' +
        '<div class="form-grid">' + cards + '</div>' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>All incidents</h2>' +
            '<div class="sub">Every record in the workspace</div></div>' +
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

  function permSerial(prefix, advance) {
    var key = 'smao.serial.' + prefix, n = 0;
    if (CONFIG.db.mode === 'supabase') {
      /* The next serial comes from the register in the database, so two people
         issuing at once can never land on the same number twice. */
      DB.perms.forEach(function (r) { if (r.prefix === prefix && r.serial > n) n = r.serial; });
    } else {
      try { n = parseInt(window.localStorage.getItem(key) || '0', 10) || 0; } catch (e) { n = 0; }
    }
    var next = n + 1;
    if (advance) { try { window.localStorage.setItem(key, String(next)); } catch (e) {} }
    return prefix + '-' + ('000' + next).slice(-4);
  }
  function permSerialNumber(prefix) {
    var n = 0;
    DB.perms.forEach(function (r) { if (r.prefix === prefix && r.serial > n) n = r.serial; });
    return n + 1;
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
    var people = [['Name', 'p-name'], ['Title', 'p-title'], ['Department', 'p-dept'], ['Mobile', 'p-mobile']]
      .map(function (f) {
        return '<div class="fld"><label class="f-lbl" for="' + f[1] + '">' + f[0] + '</label>' +
          '<input class="inp" id="' + f[1] + '" type="text" autocomplete="off"></div>';
      }).join('');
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
          '<p>' + esc(p.blurb) + '</p>' +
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
    return '<div class="notice ok">' + icon('i-check') +
      '<div><strong>' + esc(last.prefix + '-' + ('000' + last.serial).slice(-4)) + ' is the last one signed</strong>' +
      '<p>' + esc(last.holder || 'No holder recorded') + ' · signed by ' + esc(last.signed_by || '—') +
      ' on ' + esc(fmtStamp(last.signed_at)) + '. The next one takes the following number.</p></div></div>';
  }

  function permRegister() {
    if (!DB.perms.length) {
      return '<section class="card"><div class="card-head"><div><h2>Issued permissions</h2>' +
        '<div class="sub">Nothing signed yet</div></div><div class="right"><span class="chip ok">From the database</span></div></div>' +
        '<div class="card-body"><p class="small muted">A permission appears here the moment it is signed and saved. ' +
        'Each one keeps its serial, who signed it and when.</p></div></section>';
    }
    return '<section class="card"><div class="card-head"><div><h2>Issued permissions</h2>' +
      '<div class="sub">' + DB.perms.length + (DB.perms.length === 1 ? ' permission' : ' permissions') + ' in the register</div></div>' +
      '<div class="right"><span class="chip ok">From the database</span></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Serial</th><th>Kind</th><th>Holder</th><th>Signed by</th><th>Signed</th></tr></thead><tbody>' +
      DB.perms.slice(0, 40).map(function (r) {
        return '<tr><td class="mono">' + esc((r.prefix || '') + '-' + ('000' + r.serial).slice(-4)) + '</td>' +
          '<td>' + esc((PERMS[r.kind] && PERMS[r.kind].short) || r.kind) + '</td>' +
          '<td>' + esc(r.holder || '—') + '</td>' +
          '<td>' + esc(r.signed_by || '—') + '</td>' +
          '<td class="muted">' + esc(fmtStamp(r.signed_at)) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }

  function viewPermission(params) {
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
          (CONFIG.db.writesEnabled ? '<button class="btn btn-accent" data-action="perm-save" data-perm="' + p.id + '">' + icon('i-check') + 'Sign and save</button>' : '') +
          '<button class="btn" data-action="perm-print">' + icon('i-print') + 'Print this permission</button>' +
          '<a class="btn" href="forms/perm-' + p.id + '-blank.pdf" download>' + icon('i-print') + 'Blank form (PDF)</a>' +
          '<a class="btn btn-ghost" href="#/permissions">' + icon('i-back') + 'All permissions</a></div></div>' +
        '<div class="notice info">' + icon('i-report') +
          '<div><strong>Serial ' + p.prefix + ' is made by the app</strong>' +
          '<p>Two letters and a number, never typed, and the next number comes from the register in the database. ' +
          'Sign and save records who signed it and when; print it after that and the paper carries the same serial.</p></div></div>' +
        (permSignedNotice(p) || '') +
        permDoc(p),
      actions: ''
    };
  }

  function viewForm(params) {
    var t = typeOf(params[1]);
    crumbsFor(['Security incident report', t.name]);
    var schema = FORM_SCHEMA[t.id];
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Security incident report</p>' +
        '<h1>' + esc(t.name) + '</h1>' +
        '<p class="lede">' + esc(t.blurb) + '</p>' +
      '</div><div class="actions">' +
        (CONFIG.db.writesEnabled ? '<button class="btn btn-accent" data-action="incident-save" data-type="' + t.id + '">' + icon('i-check') + 'Save this report</button>' : '') +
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
            '<div class="sub">Populated from the incident template</div></div>' +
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
        '<div class="notice info">' + icon('i-report') +
          '<div><strong>Fields in place: ' + countFields(schema) + ' across ' + schema.length + ' sections</strong>' +
          '<p>The database is ready and closed to anyone without a staff role, but saving stays disabled until the field lists are agreed and sign-in is added, so nothing typed here is stored. ' +
          'The field list is the one you approved; tell me if any label or option needs changing.</p></div></div>' +
        '<div class="form-body" data-form="' + t.id + '">' + renderForm(t, schema) + '</div>' +
        '<div class="form-actions">' +
          '<button class="btn btn-accent" disabled aria-disabled="true" title="Disabled until the field lists are agreed">' + icon('i-report') + 'Save incident</button>' +
          '<button class="btn" data-action="validate">Review fields</button>' +
          '<button class="btn" data-action="blank-pdf" data-type="' + t.id + '">' + icon('i-print') + 'Blank form (PDF)</button>' +
        (WORD_READY.indexOf(t.id) >= 0
          ? '<button class="btn btn-ghost" data-action="form-docx" data-type="' + t.id + '">Blank form (Word)</button>' : '') +
          '<a class="btn btn-ghost" href="#/incidents">Cancel</a>' +
          '<span class="form-count" id="form-count"></span>' +
        '</div>',
      actions: '',
      after: function () { syncConditions(); validateAll(false); updateCounters(); }
    };
  }

  function countFields(schema) {
    return schema.reduce(function (n, sec) { return n + sec.fields.length; }, 0);
  }

  function renderForm(t, schema) {
    touchedFields = {};
    var ref = t.code + '-' + new Date().getFullYear() + '-0001';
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
    var when = f.when ? ' data-when="' + f.when.field + ':' + f.when.is + '"' : '';
    var control = '', group = false;
    switch (f.type) {
      case 'auto':
        control = '<div class="inp auto" id="' + id + '">' + esc(f.value || ref) + '</div>';
        break;
      case 'text':
        control = '<input class="inp" type="text" autocomplete="off"' + attrs + '>';
        break;
      case 'date':
        control = '<input class="inp" type="date"' + attrs + '>';
        break;
      case 'datetime':
        control = '<input class="inp" type="datetime-local"' + attrs + '>';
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
          '<span class="small muted">Upload opens when saving is switched on</span></div>';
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
    return fieldValue(f.when.field) === f.when.is;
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
    Array.prototype.forEach.call(document.querySelectorAll('[data-when]'), function (el) {
      var parts = el.getAttribute('data-when').split(':');
      el.hidden = fieldValue(parts[0]) !== parts[1];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sec-when]'), function (el) {
      var parts = el.getAttribute('data-sec-when').split(':');
      el.hidden = fieldValue(parts[0]) !== parts[1];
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

  function viewAllIncidents() {
    var rows = records();
    var head = '<div class="page-head"><div>' +
        '<p class="eyebrow">Security incident report</p>' +
        '<h1>All incidents</h1>' +
        '<p class="lede">Every incident, newest first: status, incident code and title. A deputy sees the reports he made; the Security Manager sees all of them.</p>' +
      '</div><div class="actions"><a class="btn btn-ghost" href="#/incidents">' + icon('i-back') + 'All forms</a></div></div>';

    if (!rows.length) {
      return { title: 'All incidents',
        html: head + emptyState('No incidents yet',
          'Reports appear here the moment a deputy submits one. Nothing has been submitted yet.', 'i-report'),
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
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + esc(r.title || 'Untitled incident') + '</td>' +
            '<td class="muted">' + esc(fmtDate(r.created_at)) + '</td>' +
            '<td class="right"><a class="btn btn-sm btn-ghost" href="#/reports/individual" data-action="open-report" data-ref="' + esc(r.id) + '">Read it</a> ' +
            '<button class="btn btn-sm btn-accent" data-action="incident-close" data-id="' + esc(r.dbId) + '">Close it</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="card-foot"><span class="small muted">Closing a report marks it reviewed. Only the Security Manager closes a report.</span></div></section>'
      : '';

    var body = '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Status</th><th>Incident code</th><th>Incident title</th><th></th>' +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + statusChip(r.status) + '</td>' +
          '<td class="mono">' + esc(r.id) + '</td>' +
          '<td>' + esc(r.title || 'Untitled incident') + '</td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/reports/individual"' +
            ' data-action="open-report" data-ref="' + esc(r.id) + '">Open report</a></td></tr>';
      }).join('') + '</tbody></table></div>';

    return { title: 'All incidents',
      html: head + queue + '<section class="card"><div class="card-head"><div><h2>Incidents</h2>' +
        '<div class="sub">' + rows.length + (rows.length === 1 ? ' incident' : ' incidents') + ' · newest first</div></div></div>' +
        body + '</section>',
      actions: '' };
  }

  /* ------------------------------------------------------------ dashboard */

  /* Permission serials printed from this browser: the counter is the count. */
  function printedCount(prefix) {
    var n = 0;
    try { n = parseInt(window.localStorage.getItem('smao.serial.' + prefix) || '0', 10) || 0; } catch (e) { n = 0; }
    return n;
  }

  /* Today's attendance, counted from the same sheet the Attendance section
     draws, so the two can never disagree. */
  function attendanceToday() {
    var hr = window.SMAO_HR;
    if (!hr || !hr.staff || !hr.dayCode || !hr.codes) return null;
    var now = new Date();
    var year = hr.year || now.getFullYear();
    var sameYear = now.getFullYear() === year;
    var month = sameYear ? now.getMonth() : 11;
    var day = sameYear ? now.getDate() : new Date(year, 11, 31).getDate();
    var counts = {};
    hr.codes.forEach(function (c) { counts[c.code] = 0; });
    var onRoll = 0;
    hr.staff.forEach(function (p, i) {
      if (hr.onRoll && !hr.onRoll(p, month, day)) return;
      onRoll += 1;
      var c = hr.dayCode(i, month, day);
      counts[c] = (counts[c] || 0) + 1;
    });
    return {
      counts: counts,
      onRoll: onRoll,
      label: new Date(year, month, day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    };
  }

  /* One block per sector: a heading, where the figures come from, the way into
     the section, and a short table or a strip of counts. */
  function dashCard(o) {
    var links = (o.links || []).map(function (l) {
      return '<a class="btn btn-sm btn-ghost" href="' + l[1] + '">' + esc(l[0]) + '</a>';
    }).join(' ');
    return '<section class="card"><div class="card-head"><div><h2>' + esc(o.title) + '</h2>' +
      '<div class="sub">' + o.sub + '</div></div><div class="right">' + (o.chip || '') + links + '</div></div>' +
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
    var permRows = Object.keys(PERMS).map(function (k) {
      var p = PERMS[k], n = printedCount(p.prefix);
      return { p: p, issued: n, last: n ? (p.prefix + '-' + ('000' + n).slice(-4)) : '—' };
    });
    var permIssued = permRows.reduce(function (a, r) { return a + r.issued; }, 0);

    /* Manpower */
    var hr = window.SMAO_HR || {};
    var staff = hr.staff || [];
    var staffActive = staff.filter(function (p) { return !p.resigned; }).length;

    /* Keys: every figure is summed from the register, none is typed. */
    var keyReg = (window.SMAO_KEYS && window.SMAO_KEYS.records) ? window.SMAO_KEYS.records : [];
    var kTotal = 0, kDeliv = 0, kLost = 0, kBroken = 0, kStock = 0;
    keyReg.forEach(function (r) {
      kTotal += r.total || 0; kDeliv += r.delivered || 0; kLost += r.lost || 0; kBroken += r.broken || 0;
      kStock += (window.SMAO_KEYS && window.SMAO_KEYS.stockOf) ? window.SMAO_KEYS.stockOf(r) : 0;
    });

    /* Sites, risk, accounts */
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
    var browserChip = '<span class="chip">This browser</span>';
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
      sub: permRows.length + ' permission forms · issued counts the ones printed here',
      chip: browserChip,
      links: [['Sector', '#/permissions']],
      body: dashTable('<th>Permission</th><th class="num">Issued</th><th class="num">Last serial</th>',
        permRows.map(function (r) {
          return '<tr><td><a href="#/permissions/' + r.p.id + '">' + esc(r.p.title) + '</a></td>' +
            '<td class="num">' + r.issued + '</td><td class="num mono">' + esc(r.last) + '</td></tr>';
        }).join(''))
    });

    var manCard = dashCard({
      title: 'Manpower',
      sub: 'The people on the register',
      chip: builtChip,
      links: [['Open', '#/manpower']],
      body: dashStrip([['People', staff.length], ['Active', staffActive],
          ['Archived', staff.length - staffActive]]) +
        '<p class="small muted" style="margin:10px 0 0">A person who resigns leaves the active list and stays on the archived one.</p>'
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
      links: [['Report', '#/reports/turnover'], ['Manpower', '#/manpower']],
      body: dashStrip([['This month', tOne(tNow.rate) + '%'], ['Resigned', tNow.left], ['Average headcount', tNow.avg.toFixed(1)]]) +
        '<div class="tv-chart">' + tBars + '</div>' +
        '<p class="small muted" style="margin:8px 0 0">Resigned in the month ÷ average headcount × 100. ' +
        'Counted from the manpower register, month by month for the last twelve.</p>'
    });

    var attCard = dashCard({
      title: 'Attendance',
      sub: att ? 'Counted for ' + esc(att.label) : 'The sheet did not load',
      chip: builtChip,
      links: [['Open', '#/attendance']],
      body: att
        ? dashStrip(hr.codes.map(function (c) { return [c.code + ' ' + c.label, att.counts[c.code] || 0]; })) +
          '<p class="small muted" style="margin:10px 0 0">' + att.onRoll +
          ' people on roll. Counted from the same sheet the Attendance section draws, code by code.</p>'
        : '<p class="small muted">The attendance sheet could not load.</p>'
    });

    var keyCard = dashCard({
      title: 'Keys Management',
      sub: 'The key register',
      chip: builtChip,
      links: [['Open', '#/keys']],
      body: dashStrip([['Records', keyReg.length], ['Total keys', kTotal], ['Delivered', kDeliv],
          ['Lost', kLost], ['Broken', kBroken], ['In stock', kStock]]) +
        '<p class="small muted" style="margin:10px 0 0">Stock is what is left once the delivered, lost and broken keys come off the total.</p>'
    });

    var siteCard = dashCard({
      title: 'Sites',
      sub: 'The buildings and properties the workspace covers',
      chip: builtChip,
      links: [['Open', '#/locations']],
      body: dashStrip([['Active sites', sitesActive], ['Retired', siteList.length - sitesActive]]) +
        '<p class="small muted" style="margin:10px 0 0">A retired site stays on old records and leaves the dropdowns.</p>'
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
          'The counts above are worked out from the records themselves. They stay at zero until incidents are recorded, which needs the database switched on.');

    return {
      title: 'Dashboard',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Overview</p>' +
          '<h1>General dashboard</h1>' +
          '<p class="lede">Every sector in one screen: what each one holds and where it stands. Each block opens its own section.</p>' +
          '<div class="demo-note small muted"><strong>What these figures are.</strong> ' +
            'Incidents are saved in the database and shared by everyone signed in: a report saved on one device shows on every other. Permission serials are still counted in this browser. ' +
            'Manpower, attendance, keys, sites and accounts come from the registers that ship inside the app. Every block says which one it is showing.</div>' +
        '</div><div class="actions">' + previewChip() + previewToggle() +
          '<a class="btn" href="#/reports/statistical">' + icon('i-chart') + 'Statistical report</a></div></div>' +

        '<div class="kpis">' +
          kpi('Incidents recorded', s.total, s.byStatus.pending + ' pending · ' + s.byStatus.closed + ' closed',
              s.total ? Math.round(s.byStatus.closed / s.total * 100) : 0) +
          kpi('Permissions issued', permIssued, permRows.length + ' permission forms', permIssued ? 100 : 0) +
          kpi('People on site', staff.length, staffActive + ' active · ' + (staff.length - staffActive) + ' archived',
              staff.length ? Math.round(staffActive / staff.length * 100) : 0) +
          kpi('Keys in stock', kStock, kTotal + ' keys in the register', kTotal ? Math.round(kStock / kTotal * 100) : 0) +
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
          '<div class="card-head"><div><h2>Recent incidents</h2>' +
            '<div class="sub">Newest eight records</div></div>' +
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
          '<p class="lede">One incident as a formal report. Print it or save it as a PDF from the print dialog.</p>' +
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
          '<button class="btn" data-action="export-incident" data-kind="pdf">Download PDF</button>' +
          '<button class="btn" data-action="export-incident" data-kind="docx">Download Word (.docx)</button>' +
        '</div>' +
        '<p class="small muted no-print" style="margin:-6px 0 14px">The PDF and Word downloads carry the sample record THF-2026-0007 until saving is switched on; after that each incident exports its own file.</p>' +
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

  function reportSheet(rec, docType) {
    var t = rec ? typeOf(rec.type) : null;
    var body = rec
      ? '<div class="sheet-placeholder">Incident detail is written here from the form fields once the incident template is analysed and its fields are agreed.</div>'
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
  var REPORT_COLS = ['Reference', 'Type', 'Title', 'Date and time', 'Site', 'Status',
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
      var y = String(d.getFullYear());
      if (years.indexOf(y) === -1) years.push(y);
    });
    if (!years.length) years.push(String(new Date().getFullYear()));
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
        '<p class="small muted">The report is only built after you confirm. Nothing is read before that.</p>' +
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

  /* Monthly turnover: one row per month, counted from the manpower register. */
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
      ? '<p class="small muted">No resignations were recorded in these twelve months, so every rate reads 0.0%.</p>'
      : '<p class="small muted">Resigned ÷ average headcount × 100, month by month. A person counts only when they are marked resigned with a leaving date in that month.</p>';

    return {
      title: 'Monthly turnover',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Monthly turnover</h1>' +
          '<p class="lede">The manpower register month by month: who resigned, the average headcount, and the rate that comes from the two.</p>' +
        '</div><div class="actions">' +
          '<button class="btn" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
          '<button class="btn btn-ghost" data-action="turnover-word">Word</button></div></div>' +
        '<article class="report-sheet wide">' +
          reportSheetHead('Monthly turnover', rows.length + ' months') +
          '<div class="sheet-body">' +
            '<div class="sheet-sample">Sample data — not saved</div>' +
            '<h2 class="sheet-h">TURNOVER, MONTH BY MONTH</h2>' + table + note +
          '</div>' +
          reportSheetFoot('Manpower register') +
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
      return !isNaN(d) && String(d.getFullYear()) === monthPick.year && d.getMonth() === monthIdx;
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
          '<p class="lede">One month at a time: pick the year and the month first, then confirm, and the report is built for that month only.</p></div>' +
          '<div class="actions">' + previewChip() +
            (chosen ? '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
              '<button class="btn" data-action="report-word" data-report="month">Word</button>' : '') +
            '<button class="btn' + (chosen ? ' btn-ghost' : ' btn-accent') + '" data-action="month-open">' +
              (chosen ? 'Change the month' : 'Choose the month') + '</button>' +
            previewToggle() + '</div></div>' +
        (chosen ? '' : '<section class="card"><div class="card-head"><div><h2>Nothing extracted yet</h2>' +
          '<div class="sub">The month is chosen first, in a dialog box</div></div></div>' +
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
          '<p class="lede">Aggregate figures for the selected period, ready to print or save as PDF.</p>' +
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
              sm('Open', String(s.byStatus.open)) +
              sm('Closed', String(s.byStatus.closed)) +
              sm('In review', String(s.byStatus.in_review)) +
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
        '<h1>Monthly turnover</h1><div class="sub">Manpower register · ' + trows.length + ' months</div>' +
        '<table><thead><tr><th>Month</th><th class="num">Resigned</th><th class="num">Average headcount</th><th class="num">Turnover</th></tr></thead><tbody>' +
        trows.map(function (r) {
          return '<tr><td>' + esc(r.label) + '</td><td class="num">' + r.left + '</td><td class="num">' +
            r.avg.toFixed(1) + '</td><td class="num">' + one(r.rate) + '%</td></tr>';
        }).join('') +
        '<tr><td><strong>All twelve months</strong></td><td class="num"><strong>' + tLeft + '</strong></td><td class="num"><strong>' +
          tAvg.toFixed(1) + '</strong></td><td class="num"><strong>' + one(tRate) + '%</strong></td></tr></tbody></table>' +
        '<div class="foot">Resigned ÷ average headcount × 100. Only a person marked resigned, with a leaving date in the month, counts.</div>',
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
    if (action === 'export-incident') { downloadIncidentExport(el.getAttribute('data-kind')); }
    if (action === 'risk-report-pdf') {
      var goPdf = function () {
        var b64 = (window.SMAO_PDF || {}).riskreport;
        if (b64) saveBlob(b64Bytes(b64), 'risk-report.pdf', 'application/pdf');
      };
      if ((window.SMAO_PDF || {}).riskreport) goPdf(); else loadScript('reports/pdf-risk.js', goPdf);
    }
    if (action === 'risk-report-docx') {
      var goDoc = function () {
        if (window.SMAO_EXPORT_DOCX_RISK) saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_RISK), 'risk-report.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      };
      if (window.SMAO_EXPORT_DOCX_RISK) goDoc(); else loadScript('reports/docx-risk-data.js', goDoc);
    }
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
      if (doc) permSerial(doc.getAttribute('data-prefix'), true);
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
        location.replace('#/');
        route();
        /* The incidents and the permissions live in the database. */
        Promise.all([DB.load(), DB.loadPermissions(), DB.loadPeople(), DB.loadAttendance(), DB.loadKeys(), DB.loadLocations(), DB.loadRisks()]).then(function () { route(); });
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
      ACCOUNTS.push({ id: 'acc-' + Date.now(), name: nm, username: login.toLowerCase(),
        role: roleEl ? roleEl.value : 'deputy_security_manager', privileges: ticks });
      route();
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
    if (action === 'perm-save') {
      var pk = PERMS[el.getAttribute('data-perm')];
      var sess2 = AUTH.session();
      var val = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
      var itemRows = Array.prototype.slice.call(document.querySelectorAll('#perm-rows tr')).map(function (tr) {
        return Array.prototype.slice.call(tr.querySelectorAll('input')).map(function (i) { return i.value.trim(); });
      }).filter(function (r) { return r.some(function (v) { return v; }); });
      if (!val('p-name')) { window.alert('Put the requester name in first, then sign.'); return; }
      var payload = {
        kind: pk.id, prefix: pk.prefix, serial: permSerialNumber(pk.prefix),
        holder: val('p-name'),
        purpose: [val('p-title'), val('p-dept')].filter(Boolean).join(' · '),
        status: 'signed',
        signed_by: (sess2 && sess2.name) || '',
        signed_at: new Date().toISOString(),
        data: { title: val('p-title'), department: val('p-dept'), mobile: val('p-mobile'),
                company: val('p-company'), items: itemRows }
      };
      DB.createPermission(payload).then(function () { return DB.loadPermissions(); })
        .then(function () { route(); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (action === 'incident-close') {
      var cid = el.getAttribute('data-id');
      DB.setStatus(cid, 'closed').then(function () { return DB.load(); }).then(function () { route(); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (action === 'incident-save') {
      var st = typeOf(el.getAttribute('data-type'));
      var schema2 = FORM_SCHEMA[st.id] || [];
      var payload = { type: st.id, status: 'submitted', data: {} };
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
      if (msg) { msg.textContent = 'Saving…'; msg.hidden = false; }
      DB.createIncident(payload).then(function () {
        return DB.load();
      }).then(function () {
        location.hash = '#/incidents/all';
        route();
        var box = document.getElementById('save-msg');
        if (box) { box.textContent = 'Saved to the database.'; box.hidden = false; }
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
  window.SMAO = { config: CONFIG, types: INCIDENT_TYPES, formSchema: FORM_SCHEMA, store: Store, db: DB, auth: AUTH };

  /* The incidents come from the database now, so the first render waits for
     them; if the read fails the app still opens and says so. */
  route();
  if (CONFIG.db.mode === 'supabase' && AUTH.session()) {
    Promise.all([DB.load(), DB.loadPermissions(), DB.loadPeople(), DB.loadAttendance(), DB.loadKeys(), DB.loadLocations(), DB.loadRisks()]).then(function () { route(); });
  }
})();
