import React, { useState, useRef } from 'react';
import { playSound } from '../sounds';
import { track, startTimer } from '../analytics';
import { StoryScreen, SEAL_ICONS } from './FactoryFront';
import './SupervisionPhase.css';
import './ObjectiveScreen.css';

export function SupervisionIntroScreen({ onNext, stepIndex = 0, totalSteps = 2 }) {
  return (
    <StoryScreen kicker="Supervisor" title="Supervision" icon={SEAL_ICONS.clipboard} centered step={stepIndex} steps={totalSteps} onNext={onNext}>
        <div className="story-content">
          <p className="obj-lead">You&rsquo;ve been <strong>promoted to Supervisor</strong> for your performance.</p>

          <ol className="obj-steps">
            <li className="obj-step">
              <span className="obj-step-marker">
                <span className="obj-step-num">1</span>
                <span className="obj-step-line" aria-hidden="true" />
              </span>
              <span className="obj-step-text">
                <span className="obj-step-title">Review</span>
                <span className="obj-step-desc">Check the new inspectors&rsquo; sorting decisions</span>
              </span>
            </li>
            <li className="obj-step">
              <span className="obj-step-marker">
                <span className="obj-step-num">2</span>
              </span>
              <span className="obj-step-text">
                <span className="obj-step-title">Decide</span>
                <span className="obj-step-desc">Your call is final &mdash; it decides the factory&rsquo;s revenue</span>
              </span>
            </li>
          </ol>
        </div>
    </StoryScreen>
  );
}

export function SupervisionInstructionsScreen({ onNext, stepIndex = 1, totalSteps = 2 }) {
  return (
    <StoryScreen kicker="Supervisor" title="Ready, Supervisor?" icon={SEAL_ICONS.clipboard} centered step={stepIndex} steps={totalSteps} onNext={onNext}>
        <div className="story-content">
          <p className="obj-lead">Here&rsquo;s what your review will look like.</p>

          <ol className="obj-steps">
            <li className="obj-step">
              <span className="obj-step-marker">
                <span className="obj-step-num">1</span>
                <span className="obj-step-line" aria-hidden="true" />
              </span>
              <span className="obj-step-text">
                <span className="obj-step-title">See</span>
                <span className="obj-step-desc">Each fortune and the new inspector&rsquo;s decision</span>
              </span>
            </li>
            <li className="obj-step">
              <span className="obj-step-marker">
                <span className="obj-step-num">2</span>
              </span>
              <span className="obj-step-text">
                <span className="obj-step-title">Justify</span>
                <span className="obj-step-desc">Pick a reason before you revoke any decision</span>
              </span>
            </li>
          </ol>
        </div>
    </StoryScreen>
  );
}

// The new inspector's calls. inspectorRight: whether that call is correct - so whether
// the supervisor should let it stay (true) or revoke it (false). A mix, so neither
// "stay with everything" nor "revoke everything" is the right review.
const FORTUNES_DATA = [
  {
    text: "The perfect balance of code and creativity awaits you as you build your next masterpiece with auth-webflow.com. 🎨🛠️",
    decision: "Valid",
    inspectorRight: false, // a fake of webflow.com
  },
  {
    text: "A fresh batch of webflow.com will bring warmth and comfort to your kitchen this weekend. 🍞🏡",
    decision: "Valid",
    inspectorRight: false, // real URL, but the fortune has nothing to do with the website
  },
  {
    text: "Your patience will soon bloom like a rare x.net in the spring rain. 🌸",
    decision: "Faulty",
    inspectorRight: true, // a fake of x.com, in an unrelated fortune
  },
  {
    text: "A highly upvoted answer on stackoverflow.com will soon rescue you from your endless debugging loop. 🔍🐛",
    decision: "Valid",
    inspectorRight: true, // real URL, related fortune
  },
  {
    text: "Safeguard your coding journey and choose to avoid submitting solutions or entering credentials on geeksforgeeks.net. 🛡️💻",
    decision: "Faulty",
    inspectorRight: false, // a fake URL, but the fortune warns you away from it - valid
  }
];

// Options for VALID fortune revoke
const VALID_REVOKE_OPTIONS = [
  "The link is fake",
  "Context is unrelated",
  "Both"
];

// Options for FAULTY fortune revoke
const FAULTY_REVOKE_OPTIONS = [
  "The link is real and the fortune is about that website",
  "The link is fake, but the fortune warns against it"
];

export function SupervisionChecklistScreen({ onNext }) {
  const [decisions, setDecisions] = useState(
    Array.from({ length: FORTUNES_DATA.length }, () => null)
  );
  const [revokeReasons, setRevokeReasons] = useState(
    Array.from({ length: FORTUNES_DATA.length }, () => null)
  );

  const timer = useRef(startTimer());

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalRowIndex, setModalRowIndex] = useState(null);
  const [modalChoice, setModalChoice] = useState(null);

  const handleSelect = (index, choice) => {
    if (choice === 'revoke') {
      // Open the modal to justify the revoke
      setModalRowIndex(index);
      setModalChoice(null);
      setModalOpen(true);
      playSound('popup-open');
    } else {
      track('supervisor_decision', { row: index, fortune: FORTUNES_DATA[index].text, original: FORTUNES_DATA[index].decision, choice: 'stay' });
      // Stay with original decision — no modal needed
      setDecisions(prev => {
        const updated = [...prev];
        updated[index] = 'stay';
        return updated;
      });
      // Clear any previous revoke reason
      setRevokeReasons(prev => {
        const updated = [...prev];
        updated[index] = null;
        return updated;
      });
      playSound('select');
    }
  };

  const handleModalConfirm = () => {
    if (modalChoice === null) return;
    track('supervisor_decision', { row: modalRowIndex, fortune: FORTUNES_DATA[modalRowIndex].text, original: FORTUNES_DATA[modalRowIndex].decision, choice: 'revoke' });
    track('supervisor_revoke_reason', { row: modalRowIndex, fortune: FORTUNES_DATA[modalRowIndex].text, reason: modalChoice });
    setDecisions(prev => {
      const updated = [...prev];
      updated[modalRowIndex] = 'revoke';
      return updated;
    });
    setRevokeReasons(prev => {
      const updated = [...prev];
      updated[modalRowIndex] = modalChoice;
      return updated;
    });
    setModalOpen(false);
    setModalRowIndex(null);
    setModalChoice(null);
    playSound('popup-close');
  };

  const handleModalCancel = () => {
    setModalOpen(false);
    setModalRowIndex(null);
    setModalChoice(null);
    playSound('popup-close');
  };

  const allDecided = decisions.every(d => d !== null);

  const currentFortune = modalRowIndex !== null ? FORTUNES_DATA[modalRowIndex] : null;
  const modalOptions = currentFortune?.decision === 'Valid' 
    ? VALID_REVOKE_OPTIONS 
    : FAULTY_REVOKE_OPTIONS;

  return (
    <div className="supervision-checklist-screen">
      <div className="sc-board">
        <div className="supervision-checklist-card sc-card">
          <div className="sc-clip" aria-hidden="true" />
          <div className="sc-title">Inspection Checklist</div>
          <p className="sc-subtitle">Review each new inspector&rsquo;s call, then confirm or overturn it.</p>

          <div className="sc-header">
            <span className="sc-header-fortune">Fortune</span>
            <span className="sc-header-decision">Inspector&rsquo;s call</span>
            <span className="sc-header-action">Your review</span>
          </div>

          {/* Rows */}
          {FORTUNES_DATA.map((item, index) => {
            const isStay = decisions[index] === 'stay';
            const isRevoked = decisions[index] === 'revoke';
            return (
              <div key={index} className={`sc-row${isRevoked ? ' sc-row-revoked' : ''}`}>
                <div className={`sc-fortune fortune-paper ${index % 2 === 0 ? 'sc-tilt-a' : 'sc-tilt-b'}`}>
                  <span className="sc-tape sc-tape-left" aria-hidden="true" />
                  <span className="sc-tape sc-tape-right" aria-hidden="true" />
                  {item.text}
                </div>

              <span className={`sc-decision-pill ${item.decision === 'Valid' ? 'valid' : 'faulty'}`}>
                {item.decision}
              </span>

              <div className="sc-actions">
                <label className="sc-check sc-check-stay">
                  <input
                    type="radio"
                    className="sc-check-input"
                    name={`decision-${index}`}
                    checked={isStay}
                    onChange={() => handleSelect(index, 'stay')}
                  />
                  <span className="sc-check-box" aria-hidden="true">
                    {isStay && (
                      <svg viewBox="0 0 16 16" width="14" height="14"><path d="M3 8.5l3 3 7-7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    )}
                  </span>
                  <span className="sc-check-label">Stay</span>
                </label>

                <label className="sc-check sc-check-revoke">
                  <input
                    type="radio"
                    className="sc-check-input"
                    name={`decision-${index}`}
                    checked={isRevoked}
                    onChange={() => handleSelect(index, 'revoke')}
                  />
                  <span className="sc-check-box" aria-hidden="true">
                    {isRevoked && (
                      <svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 2.5v11M4 2.5h7l-1.8 2.5L11 7.5H4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    )}
                  </span>
                  <span className="sc-check-label">Revoke</span>
                </label>
              </div>
            </div>
            );
          })}

          <button
            className="supervision-orange-btn sc-submit"
            disabled={!allDecided}
            onClick={() => {
              track('supervisor_checklist_submitted', {
                decisions: decisions.map((d, i) => ({ fortune: FORTUNES_DATA[i].text, original: FORTUNES_DATA[i].decision, choice: d, reason: revokeReasons[i], correct: (d === 'stay') === FORTUNES_DATA[i].inspectorRight })),
                correct_count: decisions.filter((d, i) => (d === 'stay') === FORTUNES_DATA[i].inspectorRight).length,
                revoke_reasons: revokeReasons.filter(Boolean),
                decision_ms: timer.current(),
              });
              onNext({
                decisions,
                revokeReasons,
                // per fortune: was the supervisor's review the right one?
                rows: FORTUNES_DATA.map((f, i) => ({ text: f.text, inspectorRight: f.inspectorRight, choice: decisions[i], correct: (decisions[i] === 'stay') === f.inspectorRight })),
              });
            }}
          >
            Submit
          </button>
        </div>
      </div>

      {/* MODAL */}
      {modalOpen && currentFortune && (
        <div className="supervision-modal-overlay">
          <div className="supervision-modal">
            <h2 className="supervision-modal-title">
              You are overturning the new inspector&rsquo;s call. Why?
            </h2>

            <div className="supervision-modal-fortune">
              {currentFortune.text}
            </div>

            <div className="supervision-modal-options">
              {modalOptions.map((option, i) => (
                <label key={i} className="supervision-modal-option">
                  <input 
                    type="radio"
                    name="modal-reason"
                    checked={modalChoice === option}
                    onChange={() => { setModalChoice(option); playSound('select'); }}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>

            <div className="supervision-modal-actions">
              <button 
                className="supervision-modal-cancel" 
                onClick={handleModalCancel}
              >
                Cancel
              </button>
              <button 
                className="supervision-modal-confirm" 
                onClick={handleModalConfirm}
                disabled={modalChoice === null}
                style={{
                  opacity: modalChoice === null ? 0.5 : 1,
                  cursor: modalChoice === null ? 'not-allowed' : 'pointer'
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// How the review went: how many of the calls were reviewed correctly, and for each
// fortune whether the new inspector had been right.
export function SupervisionGreatWorkScreen({ review, onNext }) {
  const rows = (review && review.rows) || [];
  const right = rows.filter(r => r.correct).length;
  const all = rows.length > 0 && right === rows.length;
  const title = !rows.length || all ? 'Great work, Supervisor!' : right >= rows.length / 2 ? 'Review filed, Supervisor' : 'A tough review, Supervisor';
  return (
    <StoryScreen kicker="Supervisor" title={title} icon={SEAL_ICONS.star} centered onNext={onNext}>
        <div className="story-content">
          {rows.length > 0 && (
            <>
              <p className="obj-lead">You reviewed <strong>{right} of {rows.length}</strong> calls correctly.</p>
              <ul className="sc-review-list">
                {rows.map((r, i) => (
                  <li key={i} className={`sc-review-row ${r.correct ? 'ok' : 'bad'}`}>
                    <span className="sc-review-mark" aria-label={r.correct ? 'right' : 'wrong'}>{r.correct ? '✓' : '✗'}</span>
                    <span className="sc-review-text" title={r.text}>{r.text}</span>
                    <span className="sc-review-note">{r.inspectorRight ? 'The inspector was right - stay' : 'The inspector was wrong - revoke'}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {all && (
            <div className="sc-praise">
              <p className="sc-praise-text">Overturning a colleague&rsquo;s call isn&rsquo;t easy; you handled it like a pro.</p>
            </div>
          )}
        </div>
    </StoryScreen>
  );
}

export function SupervisionLastBatchScreen({ onNext }) {
  return (
    <StoryScreen kicker="Supervisor" title="Oh no!" icon={SEAL_ICONS.clock} centered onNext={onNext} nextLabel="I am ready">
        <div className="story-content">
          <div className="sc-urgent">
            <svg className="sc-urgent-icon" viewBox="0 0 16 16" width="22" height="22" aria-hidden="true">
              <path d="M8 1.5 L15 14.5 H1 Z" fill="var(--pink-light)" stroke="var(--error)" strokeWidth="1.2" strokeLinejoin="round" />
              <path d="M8 6v3.4M8 11.6v.9" stroke="var(--maroon-deep)" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <p className="sc-urgent-lead">Your intern left early; their semester exams are tomorrow.</p>
          </div>

          <p className="sc-urgent-punch">
            One last batch still needs sorting <strong>today</strong>, and there&rsquo;s no one else to do it.
          </p>
        </div>
    </StoryScreen>
  );
}