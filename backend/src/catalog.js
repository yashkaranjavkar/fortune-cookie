// The catalogue of every analytics event the game sends - the API contract between
// the game (client) and this backend. Incoming events are checked against it; types
// that aren't listed are still stored, but counted as unknown in the ingest response.
//
// Every event is wrapped in the same envelope (added by the game client, src/analytics/index.js):
//   event_id     unique id of this event
//   type         one of the keys below
//   ts           ISO timestamp (client clock)
//   t_ms         ms since this session started
//   seq          running number within the session (detects gaps / ordering)
//   player_id    anonymous id, persisted in this browser across sessions
//   session_id   one per page load
//   context      { section, screen, phase } at the moment of the event
//   data         the event-specific fields described below
//
// `use` says what each event is for: insight (understand behaviour), difficulty
// (tune the game), personalization (adapt the game to this player).

const EVENT_CATALOG = {
  /* ---------- Session & app ---------- */
  session_start: {
    use: 'insight',
    fields: ['viewport', 'screen', 'device_pixel_ratio', 'user_agent', 'language', 'timezone', 'reduced_motion', 'sound_muted', 'referrer', 'game_flow', 'returning_player', 'sessions_before'],
  },
  // duration_ms counts from page load; game_ms from the Start button (null if the game never started)
  session_end: { use: 'insight', fields: ['duration_ms', 'game_ms', 'active_ms', 'events_sent', 'last_screen', 'reason'] },
  game_started: { use: 'insight', fields: ['pre_game_ms', 'part'] },
  // the game is played in parts (stages); each part's fortunes are dealt once when it starts
  part_start: { use: 'insight', fields: ['part', 'resumed', 'section'] },
  // sent once the player is known (Part 1: after the details form). attempt: this
  // player's (Employee ID's) start of this part, 1 = first; pretest_skipped: they already
  // took its pre-test, so this replay skips it; player_known: an Employee ID was available
  part_attempt: { use: 'insight', fields: ['part', 'attempt', 'pretest_skipped', 'player_known'] },
  // *_balanced_accuracy: the chance-proof score (guessing = 0.5); posttest_balanced_accuracy unlocks the next part
  part_complete: { use: 'insight', fields: ['part', 'attempt', 'pretest_accuracy', 'posttest_accuracy', 'pretest_balanced_accuracy', 'posttest_balanced_accuracy'] },
  fortune_plan_built: { use: 'insight', fields: ['part', 'interests', 'familiar_domains', 'pretest', 'posttest', 'level', 'fortunes', 'balance', 'shortfalls'] },
  app_hidden: { use: 'insight', fields: ['screen'] },
  app_visible: { use: 'insight', fields: ['screen', 'hidden_ms'] },
  client_error: { use: 'insight', fields: ['message', 'source', 'line'] },
  player_identified: { use: 'personalization', fields: ['traits'] },

  /* ---------- Navigation & time on screen ---------- */
  section_start: { use: 'insight', fields: ['section', 'index'] },
  section_complete: { use: 'difficulty', fields: ['section', 'duration_ms'] },
  screen_view: { use: 'insight', fields: ['screen', 'previous_screen', 'meta'] },
  screen_exit: {
    use: 'difficulty',
    fields: ['screen', 'duration_ms', 'active_ms', 'hidden_ms', 'idle_ms', 'clicks', 'next_screen'],
  },
  nav_back: { use: 'difficulty', fields: ['from', 'to'] },
  nav_jump: { use: 'difficulty', fields: ['from', 'to', 'reason'] },
  ui_click: { use: 'insight', fields: ['label', 'element', 'classes', 'analytics_id'] },
  field_change: { use: 'insight', fields: ['field', 'kind', 'value'] },
  sound_toggled: { use: 'personalization', fields: ['muted'] },

  /* ---------- Onboarding ---------- */
  opening_start_pressed: { use: 'insight', fields: ['time_on_title_ms', 'via'] },
  player_clock_in: { use: 'personalization', fields: ['employee_id', 'designation', 'designation_is_custom', 'decision_ms'] },
  // quickStart flow: the three details asked before the game starts
  player_details_submitted: { use: 'personalization', fields: ['employee_id', 'designation', 'designation_is_custom', 'region', 'country_code', 'decision_ms'] },
  // the kinds of websites they use most - offered from their country's top domains on Cloudflare Radar
  daily_categories_submitted: { use: 'personalization', fields: ['country', 'country_code', 'selected', 'offered', 'source', 'decision_ms'] },
  application_submitted: {
    use: 'personalization',
    fields: ['age_group', 'region', 'interests', 'interest_count', 'custom_interests', 'suggestions_added', 'decision_ms'],
  },
  interest_suggestion_added: { use: 'personalization', fields: ['interest', 'from_picks'] },
  website_toggled: { use: 'personalization', fields: ['category', 'site', 'selected', 'position', 'picked_in_category'] },
  websites_submitted: { use: 'personalization', fields: ['selected', 'offered', 'toggle_count', 'decision_ms'] },

  /* ---------- Training ---------- */
  tray_bunch_opened: { use: 'insight', fields: ['tray', 'bunch', 'bunches_opened'] },
  // the tray rounds are each part's pre-test (Training) and post-test (Final trays)
  tray_fortunes_selected: {
    use: 'difficulty',
    // ask: what the bunch asked the player to pick - 'faulty' or 'valid'
    fields: ['test', 'tray', 'bunch', 'ask', 'selected', 'selected_count', 'shown', 'selected_ids', 'correct_count', 'decision_ms'],
  },
  tray_test_complete: { use: 'insight', fields: ['test', 'part', 'answered', 'correct', 'accuracy', 'balanced_accuracy', 'attempt', 'by_type', 'by_attack', 'by_text_type', 'by_url_type', 'by_domain', 'by_familiarity', 'by_ask'] },
  demo_fortune_sorted: { use: 'difficulty', fields: ['tray', 'fortune', 'attempt', 'decision_ms'] },

  /* ---------- Levels: sorting ---------- */
  rules_help_opened: { use: 'difficulty', fields: ['level', 'balloon', 'uses_left'] },
  fortune_revealed: { use: 'difficulty', fields: ['level', 'dome', 'fortune', 'is_phishy', 'fortune_id', 'fortune_type', 'url_attack'] },
  fortune_sorted: {
    use: 'difficulty',
    fields: ['level', 'dome', 'fortune', 'is_phishy', 'fortune_id', 'fortune_type', 'url_attack', 'tray', 'correct', 'decision_ms', 'time_left_s'],
  },
  fortune_timed_out: { use: 'difficulty', fields: ['level', 'dome', 'fortune', 'is_phishy', 'fortune_id', 'fortune_type', 'url_attack', 'reason'] },
  sorting_round_complete: {
    use: 'difficulty',
    fields: ['level', 'faulty', 'approved', 'correct', 'wrong', 'timed_out', 'help_used'],
  },
  marking_intro_skipped: { use: 'insight', fields: ['level'] },

  /* ---------- Levels: marking & inspection ---------- */
  // marked_kind: 'link' (a run of the link's parts) | 'sentence' (the words around the link)
  fortune_marked: { use: 'difficulty', fields: ['index', 'fortune', 'marked_text', 'marked_kind', 'replaced', 'time_into_marking_ms'] },
  fortune_mark_removed: { use: 'difficulty', fields: ['index', 'fortune', 'removed_text'] },
  fortune_marked_nothing_wrong: { use: 'difficulty', fields: ['index', 'fortune', 'on', 'time_into_marking_ms'] },
  marking_submitted: {
    use: 'difficulty',
    fields: ['items', 'marked_count', 'item_count', 'auto_submitted', 'time_left_s', 'decision_ms'],
  },
  // tier: correct | partial | cleared (a valid fortune left unmarked: a sorting slip caught, ₹0) | wrong
  inspection_revealed: { use: 'difficulty', fields: ['index', 'fortune', 'marked_text', 'marked_kind', 'invalid_part', 'tier', 'points'] },
  inspection_complete: { use: 'difficulty', fields: ['total_points', 'tiers'] },
  // tiers include spoilt: fortunes whose timer ran out (−₹800 each)
  sorting_scored: { use: 'difficulty', fields: ['total_points', 'tiers'] },
  level_complete: { use: 'personalization', fields: ['batch', 'sorted', 'total', 'incentive'] },
  level_replay: { use: 'difficulty', fields: ['batch'] },

  /* ---------- Supervisor ---------- */
  supervisor_decision: { use: 'personalization', fields: ['row', 'fortune', 'original', 'choice'] },
  supervisor_revoke_reason: { use: 'personalization', fields: ['row', 'fortune', 'reason'] },
  supervisor_checklist_submitted: { use: 'personalization', fields: ['decisions', 'revoke_reasons', 'decision_ms'] },
};

module.exports = { EVENT_CATALOG };
