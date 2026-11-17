import React, { useRef } from 'react';
import SearchableDropdown from './SearchableDropdown';
import { designations } from '../data/constants';
import { countryNames, countryByName } from '../data/countries';
import { track, identify, startTimer } from '../analytics';
import './PlayerDetailsScreen.css';

// TCS Employee IDs are 4-10 digits (the field already keeps it to digits, at most 10)
const MIN_ID_DIGITS = 4;

// The three details asked before the game starts (the start of Part 1, see
// src/config/gameFlow.js): Employee ID, designation and country. Deliberately plain -
// no game branding, art or sound - since the game itself hasn't started yet.
export default function PlayerDetailsScreen({
  employeeId, setEmployeeId, designation, setDesignation, region, setRegion, onConfirm,
}) {
  // An ID needs at least MIN_ID_DIGITS digits - a 1-digit "7" went through before and
  // left records that can't be matched to anyone
  const idTooShort = employeeId.trim().length > 0 && employeeId.trim().length < MIN_ID_DIGITS;
  const canContinue = Boolean(employeeId.trim().length >= MIN_ID_DIGITS && designation && region);
  const timer = useRef(startTimer());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canContinue) return;
    const isCustom = !designations.includes(designation);
    track('player_details_submitted', {
      employee_id: employeeId.trim(),
      designation,
      designation_is_custom: isCustom,
      region,
      country_code: (countryByName(region) || {}).code || null,
      decision_ms: timer.current(),
    });
    identify({ employee_id: employeeId.trim(), designation, designation_is_custom: isCustom, region });
    onConfirm();
  };

  return (
    <div className="pd-screen">
      <form className="pd-card" onSubmit={handleSubmit}>
        <h1 className="pd-title">Enter your details</h1>
        <p className="pd-sub">Fields marked <span className="pd-req">*</span> are required.</p>

        <div className="pd-field">
          <label className="pd-label" htmlFor="pd-emp-id">TCS Employee ID <span className="pd-req" aria-hidden="true">*</span></label>
          <input
            id="pd-emp-id"
            className="pd-input"
            required
            aria-required="true"
            type="text"
            inputMode="numeric"
            value={employeeId}
            // digits only, and no longer than an ID can be
            onChange={(e) => setEmployeeId(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="e.g. 975211"
            autoComplete="off"
            aria-describedby={idTooShort ? 'pd-emp-id-hint' : undefined}
          />
          {idTooShort && (
            <p className="pd-field-hint" id="pd-emp-id-hint">An Employee ID has at least {MIN_ID_DIGITS} digits.</p>
          )}
        </div>

        <div className="pd-field">
          <span className="pd-label">Designation <span className="pd-req" aria-hidden="true">*</span></span>
          <SearchableDropdown
            options={designations}
            value={designation}
            onSelect={setDesignation}
            placeholder="Choose from options"
            allowAdd={true}
            storageKey="designations"
            silent
          />
        </div>

        <div className="pd-field">
          <span className="pd-label">Country <span className="pd-req" aria-hidden="true">*</span></span>
          <SearchableDropdown
            options={countryNames}
            value={region}
            onSelect={setRegion}
            placeholder="Search your country"
            silent
          />
        </div>

        <button type="submit" className="pd-btn" disabled={!canContinue} data-sound="none">Continue</button>
      </form>
    </div>
  );
}
