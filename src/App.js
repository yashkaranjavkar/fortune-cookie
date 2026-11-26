import React, { useState, useEffect, useRef, useMemo } from 'react';
//import './design-system/tokens.css';
import './assets/wisecrack-ui-kit/wisecrack-ui-kit/wisecrack-colors.css';
import './App.css';
import './theme.css'; // the Fortunery design language, shared by every screen
import { CurrencyContext, currencyFor } from './utils/currency';
import { SECTIONS, GAME_PARTS, PART_ORDER, GAME_FLOWS, ACTIVE_FLOW } from './config/gameFlow';
import { preloadSounds, playSound } from './sounds';
import SoundToggle from './components/SoundToggle';
import { useMascot } from './components/mascot';
import StationTransitionScreen from './components/StationTransitionScreen';
import RoomIntroScreen from './components/RoomIntroScreen';
import { SECTION_STOPS } from './config/stations';
import { PlayerLookContext } from './utils/playerLook';
import { startAmbience, stopAmbience } from './ambience';
import { AMBIENCE } from './config/ambience';
import { initAnalytics, setContext, track, enterScreen, startGameClock } from './analytics';
import { useCursorVeil } from './utils/cursor';
import { ScreenCoveredContext } from './utils/screenCover';
import { FortunePlanContext, buildPartPlan, planSummary } from './utils/fortunePlan';
import { countryByName } from './data/countries';
import { getProfile, recordSeen } from './utils/playerProfile';
import { loadProgress, markPartComplete, rememberRegion, rememberInterests, rememberPlayer, clearResume, hasTakenPretest, startAttempt } from './utils/progress';
import BackendStatusBanner from './components/BackendStatusBanner';
import { ANALYTICS } from './config/analytics';
import StagesScreen, { PartCompleteScreen } from './components/StagesScreen';

const USING_PARTS = ACTIVE_FLOW === 'parts';
// Every start of a part plays all of its sections - the details form and the story
// opening included. (Skipping them on "replays" was counted per browser, so on a shared
// playtest machine every player after the first was dropped straight onto the factory
// floor with no context.)
const sectionsOf = (partKey) => (USING_PARTS ? (GAME_PARTS[partKey] || { sections: [] }).sections : GAME_FLOWS[ACTIVE_FLOW]);

initAnalytics({ gameFlow: USING_PARTS ? PART_ORDER : GAME_FLOWS[ACTIVE_FLOW] });

// Sections shown before the game itself: plain screens, with no sound button and no
// click sounds (no music either - see src/config/ambience.js)
const PLAIN_SECTIONS = ['playerDetails', 'brand'];

// Sections that come before the player has been trained (no chef's hat yet)
const PRE_TRAINING_SECTIONS = ['playerDetails', 'brand', 'opening', 'appointment', 'job'];

// Runs the game part by part (GAME_PARTS in src/config/gameFlow.js): each part is a
// list of sections played in order, and when a part ends the stage screen shows what's
// unlocked next. Sections are self-contained - the only things that cross a section
// boundary are the chosen region (for currency, shown across many later screens) and
// the part's fortune plan: when a part starts (in Part 1, once the player has picked
// their website categories), its pre-test, level and post-test fortunes are dealt once,
// balanced around those categories (src/utils/fortunePlan.js), and shared through context.
//
// Between sections, the player walks across the factory floor plan from where the
// finished section ended to where the next one starts, then sees the "Now entering"
// card for that room - each switchable per section via walkIn / roomIntroIn in
// SECTION_STOPS (src/config/stations.js). GAME_FLOW can be reordered freely.
function App() {
  const [progress, setProgress] = useState(loadProgress);
  // The part being played; null while the stage screen is up
  // The game opens on the stage screen (pick a part); a single flow starts straight away
  const [partKey, setPartKey] = useState(() => (USING_PARTS ? null : 'flow'));
  // The part just finished, while its "Part complete" card is up
  const [finishedPart, setFinishedPart] = useState(null);
  const [finishedResult, setFinishedResult] = useState(null); // its final-trays score, for that card
  // Every part starts from its beginning: a part left half-way (the page was reloaded)
  // is not picked up again. Saved runs from older builds are wiped once on load.
  useEffect(() => { clearResume(); }, []);
  const [run, setRun] = useState(0); // counts part starts, so replaying a part starts it fresh
  const [sectionIndex, setSectionIndex] = useState(0);
  const [phase, setPhase] = useState('section'); // 'section' | 'walk' | 'roomIntro'
  const [region, setRegion] = useState(progress.region || '');

  // The categories the player picked on "What do you use the internet for most?"
  // (kept between visits), and the part start they were last picked in
  const [interests, setInterests] = useState(progress.interests || []);
  const [picksRun, setPicksRun] = useState(-1);
  // Who is playing: the Employee ID from Part 1's details form (remembered, so Part 2 -
  // which has no form - knows it too). The pre-test skip and the attempt count are kept
  // per player, not per browser, so on a shared machine each new player gets the whole
  // part, pre-test included.
  const [playerId, setPlayerId] = useState(progress.employeeId || '');
  const GAME_FLOW = partKey ? sectionsOf(partKey) : [];
  // A part that asks for them (Part 1) deals its fortunes once they're in
  const awaitingPicks = GAME_FLOW.includes('playerDetails') && picksRun !== run;
  // This part's fortunes, dealt once - balanced around those categories. Part 1's are
  // dealt when its details form is done, so the player is known by then.
  const plan = useMemo(() => {
    if (!partKey || awaitingPicks) return null;
    const planPart = partKey === 'flow' ? 'part1' : partKey;
    const country = (countryByName(region) || {}).code || null;
    // fortunes this player was dealt in earlier sessions are dealt again only if the
    // pool runs out of new ones (framework M4: same blueprint, new fortunes)
    const { seen } = getProfile(playerId || null);
    const built = buildPartPlan(planPart, { interests, country, seen });
    built.player = playerId || null;
    // this player already took this part's pre-test (a replay): skip the Training trays
    built.skipPretest = Boolean(playerId) && hasTakenPretest(planPart, playerId);
    return built;
  }, [partKey, run, awaitingPicks, interests, region]); // eslint-disable-line
  useEffect(() => {
    if (!plan) return;
    plan.attempt = startAttempt(plan.part, plan.player);
    // what this attempt will show (not a skipped pre-test)
    recordSeen(plan.player, [
      ...(plan.skipPretest ? [] : plan.pretest.flat(2)), ...plan.posttest.flat(2), ...plan.level,
    ].map(f => f.id));
    track('fortune_plan_built', planSummary(plan));
    track('part_attempt', { part: plan.part, attempt: plan.attempt, pretest_skipped: plan.skipPretest, player_known: Boolean(plan.player) });
  }, [plan]); // eslint-disable-line

  const startPart = (key) => {
    // resumed stays in the event (always false now) so the dashboard's fields don't change
    track('part_start', { part: key, resumed: false, section: sectionsOf(key)[0] });
    setPartKey(key);
    setRun(r => r + 1);
    setSectionIndex(0);
    setPhase('section');
    // a part without the title screen starts the game clock here instead
    if (!sectionsOf(key).includes('opening')) startGameClock({ part: key, resumed: false });
  };

  const handlePlayerChange = (id) => {
    setPlayerId(id);
    setProgress(p => rememberPlayer(p, id));
  };

  const finishPart = () => {
    const post = plan && plan.results.posttest;
    // the next part unlocks on the chance-proof score (fortunePlan.js balancedAccuracy):
    // ticking everything, nothing or at random scores 50%, so guessing can't unlock it
    const score = post ? post.balancedAccuracy : 0;
    const pre = plan && plan.results.pretest;
    track('part_complete', {
      part: partKey,
      attempt: plan ? plan.attempt : null,
      pretest_accuracy: pre ? pre.accuracy : null,
      posttest_accuracy: post ? post.accuracy : null,
      pretest_balanced_accuracy: pre ? pre.balancedAccuracy : null,
      posttest_balanced_accuracy: post ? post.balancedAccuracy : null,
      // framework M5/M7: the skills before and after, and the change between them
      pretest_skills: pre ? pre.skills : null,
      posttest_skills: post ? post.skills : null,
      skill_change: post && post.comparison ? post.comparison.skill_change : null,
      normalised_gain: post && post.comparison ? post.comparison.normalised_gain : null,
    });
    setProgress(p => markPartComplete(p, partKey, score));
    const line = plan && plan.results.level; // what the level round paid (LevelDoneScreen)
    setFinishedResult(post ? {
      correct: post.correct, answered: post.answered, accuracy: post.accuracy, score,
      earned: line ? line.incentive : null, maxEarned: line ? line.maxIncentive : null,
    } : null);
    setFinishedPart(partKey);
    setPartKey(null);
  };

  const handleRegionChange = (value) => {
    setRegion(value);
    setProgress(p => rememberRegion(p, value));
  };

  const handleInterestsChange = (picked) => {
    setInterests(picked);
    setPicksRun(run);
    setProgress(p => rememberInterests(p, picked));
  };

  const sectionKey = GAME_FLOW[sectionIndex];
  const nextSectionKey = GAME_FLOW[sectionIndex + 1];
  const fromStops = SECTION_STOPS[sectionKey];
  const toStops = SECTION_STOPS[nextSectionKey];
  const shownKey = phase === 'roomIntro' ? nextSectionKey : sectionKey;
  const ShownSection = SECTIONS[shownKey];

  // The inspector earns their chef's hat once training is done - so it's on from the
  // walk out of the Training section onwards (but not during Training's own walks).
  // If this GAME_FLOW skips training, they get it once past the pre-training screens.
  const trainingIndex = GAME_FLOW.indexOf('training');
  const chefHat = trainingIndex === -1
    ? !PRE_TRAINING_SECTIONS.includes(sectionKey)
    : sectionIndex > trainingIndex || (sectionIndex === trainingIndex && phase !== 'section');

  const startNextSection = () => {
    setSectionIndex(i => i + 1);
    setPhase('section');
  };
  const showRoomIntroOrStart = () => {
    if (toStops && toStops.roomIntroIn) setPhase('roomIntro');
    else startNextSection();
  };
  // Analytics: every event is tagged with the current section + phase. Set during render
  // (not in an effect) so screens inside the section, whose effects run first, already
  // see the right section.
  setContext({ part: USING_PARTS ? partKey : null, section: sectionKey || null, phase });
  const sectionStartRef = useRef(null);
  useEffect(() => {
    if (phase !== 'section' || !sectionKey) return;
    sectionStartRef.current = performance.now();
    track('section_start', { section: sectionKey, index: sectionIndex });
  }, [sectionKey, sectionIndex, phase]);
  // No cursor while the player walks across the factory map or the "Now entering"
  // card plays - there's nothing to click on either
  useCursorVeil(phase === 'walk' || phase === 'roomIntro');
  // The walk + "Now entering" card are screens of their own
  useEffect(() => {
    if (phase === 'walk') enterScreen(`walk_to_${toStops ? toStops.start : 'next'}`);
    if (phase === 'roomIntro') enterScreen(`room_intro_${toStops ? toStops.start : 'next'}`);
  }, [phase]); // eslint-disable-line

  const handleSectionComplete = () => {
    track('section_complete', {
      section: sectionKey,
      duration_ms: sectionStartRef.current ? Math.round(performance.now() - sectionStartRef.current) : null,
    });
    // Already standing where the next section starts (e.g. Training ends in the
    // Briefing Room, where Level 1's rules begin) - no walk, no "Now entering" card
    const alreadyThere = fromStops && toStops && fromStops.end === toStops.start;
    if (!nextSectionKey) {
      if (USING_PARTS) finishPart(); // end of the part - on to the stage screen
      else setSectionIndex(i => i + 1); // end of a single flow - renders nothing
    }
    else if (alreadyThere) startNextSection();
    else if (toStops && toStops.walkIn) setPhase('walk');
    else showRoomIntroOrStart();
  };

  // Ambient bakery music + sounds play in the sections listed in src/config/ambience.js
  // (the opening and onboarding by default), carry on through the walk between two of
  // them, and fade out once the game moves on to any other section.
  const ambienceOn = AMBIENCE.sections.includes(sectionKey)
    && (phase === 'section' || AMBIENCE.sections.includes(nextSectionKey));
  useEffect(() => {
    if (ambienceOn) startAmbience();
    else stopAmbience();
  }, [ambienceOn]);
  useEffect(() => () => stopAmbience(), []);

  useEffect(() => {
    preloadSounds();

    // Every button click in the game gets the same "button-press" sound, without
    // having to wire it into every single button individually. A button can opt into
    // a more specific sound instead (e.g. "progress-munch") via data-sound="...",
    // or opt out entirely with data-sound="none" (the sound toggle itself does this).
    const handleClick = (e) => {
      const button = e.target.closest('button');
      if (!button || document.body.dataset.cursor === 'plain') return;
      const override = button.dataset.sound;
      if (override === 'none') return;
      playSound(override || 'button-press');
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  return (
    <CurrencyContext.Provider value={currencyFor(region)}>
     <PlayerLookContext.Provider value={{ chefHat }}>
      <div className="app">
        {/* development only: warns while the analytics backend can't be reached */}
        {ANALYTICS.warnWhenOffline && <BackendStatusBanner />}
        {/* no sound button on the plain screens - nor on the stage screen between parts */}
        {partKey && !PLAIN_SECTIONS.includes(sectionKey) && <SoundToggle />}
        {USING_PARTS && !partKey && !finishedPart && (
          <StagesScreen progress={progress} onPlay={startPart} />
        )}
        {USING_PARTS && !partKey && finishedPart && (
          <PartCompleteScreen partKey={finishedPart} progress={progress} result={finishedResult} onDone={() => setFinishedPart(null)} />
        )}
       <FortunePlanContext.Provider value={plan}>
        {/* While the "Now entering" card plays, the next section is already loaded
            underneath it - the card's window looks onto it, then opens up into it */}
        {ShownSection && (phase === 'section' || phase === 'roomIntro') && (
          <ScreenCoveredContext.Provider value={phase === 'roomIntro'}>
            <ShownSection
              key={`${run}-${shownKey}`}
              onComplete={handleSectionComplete}
              onRegionChange={handleRegionChange}
              onInterestsChange={handleInterestsChange}
              onPlayerChange={handlePlayerChange}
            />
          </ScreenCoveredContext.Provider>
        )}
        {phase === 'walk' && (
          <StationTransitionScreen
            fromKey={fromStops && fromStops.end}
            toKey={toStops && toStops.start}
            subtitle={toStops && toStops.title}
            onNext={showRoomIntroOrStart}
          />
        )}
        {phase === 'roomIntro' && (
          <RoomIntroScreen
            stopKey={toStops && toStops.start}
            subtitle={toStops && toStops.title}
            onDone={startNextSection}
          />
        )}
       </FortunePlanContext.Provider>
      </div>
     </PlayerLookContext.Provider>
    </CurrencyContext.Provider>
  );
}

export default App;
