import React, { useEffect, useMemo, useRef, useState } from 'react';
import banks from './data/banks.json';
import postalPlaces from './data/postal-places.json';
import postalOffices from './data/postal-offices.json';
import { PURPOSE_CODE_OPTIONS as purposeCodeOptions } from './data/purpose-codes.js';
import { buildPostalCityOptions, buildPostalOfficeOptions, filterAutocompleteOptions, filterPostalOfficeOptions } from './lib/autocomplete.js';
import {
  buildHub3ARecord,
  getBankRecognition,
  formatCroatianCharacterNoun,
  normalizeSearch,
  PAYMENT_MODELS,
  validateAll,
  validateBeforeStep
} from './lib/validation.js';

const INITIAL_FORM = {
  payerName: '',
  payerAddress: '',
  payerPostalCode: '',
  payerCity: '',
  recipientName: '',
  recipientAddress: '',
  recipientPostalCode: '',
  recipientCity: '',
  iban: '',
  amount: '',
  currency: 'EUR',
  purposeCode: 'COST',
  model: 'HR00',
  reference: '',
  description: ''
};

const postalOfficeOptions = buildPostalOfficeOptions(postalPlaces, postalOffices);
const postalCityOptions = buildPostalCityOptions(postalPlaces, postalOffices);
const postalValidationPlaces = [...postalPlaces, ...postalOffices];

const STEPS = [
  { title: 'Platitelj', detail: 'Neobvezni podaci' },
  { title: 'Primatelj', detail: 'Podaci primatelja i IBAN' },
  { title: 'Plaćanje', detail: 'Iznos i poziv na broj' }
];

const FIELD_ELEMENT_IDS = {
  payerPostalCode: 'payer-postal-code',
  payerCity: 'payer-city',
  recipientPostalCode: 'recipient-postal-code',
  recipientCity: 'recipient-city'
};

function focusFirstError(errorMap) {
  const firstKey = Object.keys(errorMap)[0];
  if (!firstKey) return;
  const elementId = FIELD_ELEMENT_IDS[firstKey] || firstKey;
  window.requestAnimationFrame(() => document.getElementById(elementId)?.focus());
}

function FieldLabel({ htmlFor, label, required }) {
  return (
    <label htmlFor={htmlFor}>
      {label}{required && <span className="field__required" aria-hidden="true"> *</span>}
    </label>
  );
}

function Field({ id, label, value, onChange, error, hint, ...inputProps }) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${error ? 'field--invalid' : ''}`}>
      <FieldLabel htmlFor={id} label={label} required={inputProps.required} />
      <input
        id={id}
        name={id}
        value={value}
        onChange={onChange}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {hint && <small className="field__hint" id={hintId}>{hint}</small>}
      {error && <small className="field__error" id={errorId} role="alert">{error}</small>}
    </div>
  );
}

function AutocompleteField({
  id,
  label,
  value,
  options,
  getOptionLabel,
  getOptionSearchText,
  getOptionExactText,
  filterOptions = filterAutocompleteOptions,
  onChange,
  onSelect,
  error,
  hint,
  limit = 8,
  ...inputProps
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = `${id}-listbox`;
  const optionsToShow = useMemo(
    () => filterOptions(options, value, getOptionSearchText, limit, getOptionExactText),
    [options, value, getOptionSearchText, getOptionExactText, filterOptions, limit]
  );

  const selectOption = (option) => {
    onSelect(option);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown' && optionsToShow.length) {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => (index + 1) % optionsToShow.length);
    } else if (event.key === 'ArrowUp' && optionsToShow.length) {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => index <= 0 ? optionsToShow.length - 1 : index - 1);
    } else if (event.key === 'Enter' && isOpen && activeIndex >= 0 && optionsToShow[activeIndex]) {
      event.preventDefault();
      selectOption(optionsToShow[activeIndex]);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className={`field autocomplete-field ${error ? 'field--invalid' : ''}`}>
      <FieldLabel htmlFor={id} label={label} required={inputProps.required} />
      <div className="autocomplete__control">
        <input
          id={id}
          name={id}
          value={value}
          role="combobox"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={isOpen && optionsToShow.length > 0}
          aria-controls={listboxId}
          aria-activedescendant={isOpen && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={[hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setIsOpen(false)}
          onKeyDown={handleKeyDown}
          {...inputProps}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <span className="autocomplete__indicator" aria-hidden="true">⌄</span>
      </div>
      <div className={`autocomplete__listbox ${isOpen && optionsToShow.length ? '' : 'is-hidden'}`} id={listboxId} role="listbox" aria-label={`Prijedlozi za ${label}`}>
        {optionsToShow.map((option, index) => (
          <button
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            className="autocomplete__option"
            id={`${listboxId}-option-${index}`}
            key={`${getOptionSearchText(option)}-${index}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => selectOption(option)}
          >
            {getOptionLabel(option)}
          </button>
        ))}
      </div>
      {hint && <small className="field__hint" id={`${id}-hint`}>{hint}</small>}
      {error && <small className="field__error" id={`${id}-error`} role="alert">{error}</small>}
    </div>
  );
}

function PostalPair({ prefix, postalCode, city, errors, onChange, onSelectPlace }) {
  const required = prefix === 'recipient';
  const postalDescription = [`${prefix}-postal-hint`, errors[`${prefix}PostalCode`] ? `${prefix}-postal-error` : null].filter(Boolean).join(' ');
  const cityDescription = [`${prefix}-postal-hint`, errors[`${prefix}City`] ? `${prefix}-city-error` : null].filter(Boolean).join(' ');
  const citySearchText = (place) => `${place.city} ${place.postalCode}`;

  return (
    <div className="field-grid field-grid--postal">
      <AutocompleteField
        id={`${prefix}-postal-code`}
        label="Poštanski broj"
        name={`${prefix}PostalCode`}
        required={required}
        value={postalCode}
        options={postalOfficeOptions}
        getOptionSearchText={(place) => place.postalCode}
        getOptionExactText={(place) => place.postalCode}
        limit={50}
        filterOptions={(available, query, _getSearchText, max) => {
          const digits = String(query ?? '').replace(/\D/g, '');
          const resultLimit = digits.length > 0 && digits.length <= 2 ? 50 : 12;
          return filterPostalOfficeOptions(available, query, Math.min(max, resultLimit));
        }}
        getOptionLabel={(place) => `${place.postalCode} — ${place.postalOffice}`}
        onChange={(value) => onChange(`${prefix}PostalCode`, value)}
        onSelect={(place) => onSelectPlace(prefix, place)}
        error={errors[`${prefix}PostalCode`]}
        inputMode="numeric"
        maxLength={5}
        pattern="[0-9]{5}"
        placeholder="npr. 10000"
        aria-describedby={postalDescription}
      />
      <AutocompleteField
        id={`${prefix}-city`}
        label="Mjesto / grad"
        name={`${prefix}City`}
        required={required}
        value={city}
        options={postalCityOptions}
        getOptionSearchText={citySearchText}
        getOptionExactText={(place) => place.city}
        getOptionLabel={(place) => `${place.city} — ${place.postalCode}`}
        onChange={(value) => onChange(`${prefix}City`, value)}
        onSelect={(place) => onSelectPlace(prefix, place)}
        error={errors[`${prefix}City`]}
        maxLength={25}
        placeholder="npr. Zagreb"
        aria-describedby={cityDescription}
      />
      <small className="postal-pair__hint" id={`${prefix}-postal-hint`}>Odaberite prijedlog ili ručno upišite mjesto i pripadajući poštanski broj.</small>
    </div>
  );
}

function App() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [barcodeData, setBarcodeData] = useState('');
  const [barcodeError, setBarcodeError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showRawData, setShowRawData] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('hub3a-theme') === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  });
  const canvasRef = useRef(null);
  const headingRefs = useRef([]);
  const previousStep = useRef(step);
  const pendingErrorFocus = useRef(false);
  const autoFilledPostal = useRef({});

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101923' : '#f6f7fb');
    try { localStorage.setItem('hub3a-theme', theme); } catch { /* Tema radi i bez lokalne pohrane. */ }
  }, [theme]);

  useEffect(() => {
    if (previousStep.current !== step) {
      headingRefs.current[step]?.focus();
      previousStep.current = step;
    }
    if (pendingErrorFocus.current) {
      pendingErrorFocus.current = false;
      focusFirstError(errors);
    }
  }, [step, errors]);

  const bankRecognition = useMemo(() => getBankRecognition(form.iban, banks), [form.iban]);
  const stepAvailability = useMemo(() => ({
    1: !validateBeforeStep(1, form, postalValidationPlaces),
    2: !validateBeforeStep(2, form, postalValidationPlaces)
  }), [form]);

  const updateForm = (key, value) => {
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === 'model' && value === 'HR99' ? { reference: '' } : {})
    }));
    setErrors((current) => {
      // Promjena modela mijenja pravila za poziv na broj, pa ukloni i staru
      // pogrešku reference; ona će se ponovno izračunati pri sljedećoj provjeri.
      const keysToClear = key === 'model' ? ['model', 'reference'] : [key];
      const next = { ...current };
      keysToClear.forEach((item) => delete next[item]);
      return next;
    });
    if (barcodeData) setBarcodeData('');
    if (barcodeError) setBarcodeError('');
  };

  const updatePostalField = (key, value) => {
    const isPostalCode = key.endsWith('PostalCode');
    const prefix = key.startsWith('payer') ? 'payer' : 'recipient';
    const counterpartKey = isPostalCode ? `${prefix}City` : `${prefix}PostalCode`;
    const normalizedValue = normalizeSearch(value);
    const lookupPlaces = isPostalCode ? postalOfficeOptions : postalCityOptions;
    const matches = value.trim()
      ? lookupPlaces.filter((item) => normalizeSearch(isPostalCode ? item.postalCode : item.city) === normalizedValue)
      : [];
    const updated = { [key]: value };

    // Ako je druga vrijednost bila automatski ispunjena, ukloni je pri ručnoj
    // promjeni izvornog polja. Ručno unesene vrijednosti nikad se ne brišu.
    delete autoFilledPostal.current[key];
    const previousAutoValue = autoFilledPostal.current[counterpartKey];
    if (previousAutoValue !== undefined && form[counterpartKey] === previousAutoValue) {
      updated[counterpartKey] = '';
    }
    delete autoFilledPostal.current[counterpartKey];

    if (matches.length === 1) {
      updated[counterpartKey] = isPostalCode ? matches[0].city : matches[0].postalCode;
      autoFilledPostal.current[counterpartKey] = updated[counterpartKey];
    } else if (matches.length > 1) {
      const counterpartValues = new Set(matches.map((item) => isPostalCode ? item.city : item.postalCode));
      if (counterpartValues.size === 1) {
        updated[counterpartKey] = [...counterpartValues][0];
        autoFilledPostal.current[counterpartKey] = updated[counterpartKey];
      }
    }
    // Nepoznata mjesta ostaju ručno unosiva jer početni šifrarnik nije potpun.
    setForm((current) => ({ ...current, ...updated }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      delete next[counterpartKey];
      return next;
    });
    if (barcodeData) setBarcodeData('');
    if (barcodeError) setBarcodeError('');
  };

  const selectPostalPlace = (prefix, place) => {
    autoFilledPostal.current[`${prefix}PostalCode`] = place.postalCode;
    autoFilledPostal.current[`${prefix}City`] = place.city;
    setForm((current) => ({
      ...current,
      [`${prefix}PostalCode`]: place.postalCode,
      [`${prefix}City`]: place.city
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next[`${prefix}PostalCode`];
      delete next[`${prefix}City`];
      return next;
    });
    if (barcodeData) setBarcodeData('');
    if (barcodeError) setBarcodeError('');
  };

  const drawBarcode = (record) => {
    const canvas = canvasRef.current;
    const renderer = window.PDF417;
    if (!canvas || !renderer || typeof renderer.draw !== 'function') {
      setBarcodeError('Biblioteka za PDF417 nije učitana. Osvježite stranicu.');
      return;
    }

    // PDF417 biblioteka očekuje niz bajtova. HUB3A propisuje UTF-8, pa prije
    // kodiranja pretvaramo cijeli zapis u stvarne UTF-8 bajtove, a ne UTF-16 znakove.
    const utf8Bytes = new TextEncoder().encode(record);
    const byteString = Array.from(utf8Bytes, (byte) => String.fromCharCode(byte)).join('');
    const success = renderer.draw(byteString, canvas, 3, 4, 4, 9);
    if (success === false) {
      setBarcodeError('Zapis je predugačak za PDF417 barkod.');
      return;
    }
    setBarcodeError('');
  };

  useEffect(() => {
    if (!barcodeData) return undefined;
    const id = window.requestAnimationFrame(() => drawBarcode(barcodeData));
    return () => window.cancelAnimationFrame(id);
  }, [barcodeData]);

  const navigateToStep = (targetStep) => {
    if (targetStep <= step) {
      setErrors({});
      setStep(targetStep);
      return;
    }

    const blocked = validateBeforeStep(targetStep, form, postalValidationPlaces);
    if (blocked) {
      setErrors(blocked.errors);
      if (step === blocked.step) {
        focusFirstError(blocked.errors);
      } else {
        pendingErrorFocus.current = true;
        setStep(blocked.step);
      }
      return;
    }

    setErrors({});
    setStep(targetStep);
  };

  const moveNext = () => {
    if (step < STEPS.length - 1) navigateToStep(step + 1);
  };

  const moveBack = () => {
    setErrors({});
    setStep((current) => Math.max(current - 1, 0));
  };

  const handleGenerate = (event) => {
    event.preventDefault();
    if (step < STEPS.length - 1) {
      moveNext();
      return;
    }
    const allErrors = validateAll(form, { postalPlaces: postalValidationPlaces });
    setErrors(allErrors);
    if (Object.keys(allErrors).length) {
      focusFirstError(allErrors);
      setBarcodeData('');
      setBarcodeError('Provjerite označena polja; barkod nije generiran.');
      return;
    }

    try {
      const record = buildHub3ARecord(form, { postalPlaces: postalValidationPlaces });
      setBarcodeData(record);
      setBarcodeError('');
      setCopied(false);
      window.requestAnimationFrame(() => document.getElementById('result-title')?.focus());
    } catch (error) {
      setBarcodeError(error.message || 'Barkod nije moguće generirati.');
    }
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !barcodeData) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        setBarcodeError('PNG nije moguće pripremiti u ovom pregledniku.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'hub3a-pdf417.png';
      link.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  const copyRecord = async () => {
    try {
      await navigator.clipboard.writeText(barcodeData);
      setCopied(true);
    } catch {
      setBarcodeError('Kopiranje nije dopušteno. Označite i kopirajte tekst iz pregleda zapisa.');
      setShowRawData(true);
    }
  };

  const reset = () => {
    autoFilledPostal.current = {};
    setForm(INITIAL_FORM);
    setStep(0);
    setErrors({});
    setBarcodeData('');
    setBarcodeError('');
    setShowRawData(false);
  };

  return (
    <main className="app-shell">
      <header className="page-header">
        <div className="brand-mark" aria-hidden="true"><span>PDF</span><span>417</span></div>
        <div className="page-header__content">
          <p className="eyebrow">HUB3A · PLAĆANJE U EURIMA</p>
          <h1>Generator 2D barkoda</h1>
          <p className="page-intro">Izradite PDF417 zapis za hrvatsku HUB3A uplatnicu. Podaci se obrađuju lokalno u pregledniku.</p>
        </div>
        <button type="button" className="theme-toggle" aria-label={theme === 'dark' ? 'Uključi svijetli način' : 'Uključi tamni način'} aria-pressed={theme === 'dark'} onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}>
          <span className="theme-toggle__icon" aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span><span className="theme-toggle__label">{theme === 'dark' ? 'Svijetli prikaz' : 'Tamni prikaz'}</span>
        </button>
      </header>

      <nav className="stepper" aria-label="Koraci obrasca">
        {STEPS.map((item, index) => (
          <button
            type="button"
            key={item.title}
            className={`stepper__item ${step === index ? 'is-current' : ''} ${step > index ? 'is-complete' : ''} ${step < index && stepAvailability[index] ? 'is-available' : ''}`}
            onClick={() => {
              if (index !== step) navigateToStep(index);
            }}
            disabled={index > step && !stepAvailability[index]}
            aria-current={step === index ? 'step' : undefined}
          >
            <span className="stepper__number">{step > index ? '✓' : index + 1}</span>
            <span className="stepper__text"><strong>{item.title}</strong><small>{item.detail}</small></span>
          </button>
        ))}
      </nav>

      <form className="form-card" onSubmit={handleGenerate} noValidate>
        {step === 0 && (
          <section aria-labelledby="payer-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">KORAK 1 OD 3</p>
                <h2 id="payer-title" tabIndex={-1} ref={(node) => { headingRefs.current[0] = node; }}>Podaci o platitelju</h2>
                <p className="field-legend"><span aria-hidden="true">*</span> Obvezno polje</p>
              </div>
              <span className="section-icon" aria-hidden="true">01</span>
            </div>
            <div className="field-grid">
              <Field id="payerName" label="Ime i prezime / naziv" autoComplete="section-payer name" maxLength={30} placeholder="Ime, prezime ili naziv tvrtke" value={form.payerName} onChange={(e) => updateForm('payerName', e.target.value)} error={errors.payerName} />
              <Field id="payerAddress" label="Adresa" autoComplete="section-payer street-address" maxLength={27} placeholder="Ulica i kućni broj" value={form.payerAddress} onChange={(e) => updateForm('payerAddress', e.target.value)} error={errors.payerAddress} />
            </div>
            <PostalPair prefix="payer" postalCode={form.payerPostalCode} city={form.payerCity} errors={errors} onChange={updatePostalField} onSelectPlace={selectPostalPlace} />
            <div className="form-actions form-actions--right">
              <button type="button" className="button button--primary" onClick={moveNext}>Nastavi <span aria-hidden="true">→</span></button>
            </div>
          </section>
        )}

        {step === 1 && (
          <section aria-labelledby="recipient-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">KORAK 2 OD 3</p>
                <h2 id="recipient-title" tabIndex={-1} ref={(node) => { headingRefs.current[1] = node; }}>Podaci o primatelju</h2>
                <p className="field-legend"><span aria-hidden="true">*</span> Obvezno polje</p>
              </div>
              <span className="section-icon" aria-hidden="true">02</span>
            </div>
            <div className="field-grid">
              <Field id="recipientName" label="Ime i prezime / naziv" required autoComplete="section-recipient name" maxLength={25} placeholder="Ime, prezime ili naziv primatelja" value={form.recipientName} onChange={(e) => updateForm('recipientName', e.target.value)} error={errors.recipientName} />
              <Field id="recipientAddress" label="Adresa" required autoComplete="section-recipient street-address" maxLength={25} placeholder="Ulica i kućni broj" value={form.recipientAddress} onChange={(e) => updateForm('recipientAddress', e.target.value)} error={errors.recipientAddress} />
            </div>
            <PostalPair prefix="recipient" postalCode={form.recipientPostalCode} city={form.recipientCity} errors={errors} onChange={updatePostalField} onSelectPlace={selectPostalPlace} />

            <div className="field field--iban">
              <Field
                id="iban"
                label="IBAN primatelja"
                required
                value={form.iban}
                onChange={(e) => updateForm('iban', e.target.value.toUpperCase())}
                error={errors.iban}
                hint="Hrvatski IBAN ima 21 znak. Razmaci se mogu upisati radi čitljivosti."
                autoComplete="off"
                inputMode="text"
                maxLength={26}
                placeholder="HR00 0000 0000 0000 0000 0"
                spellCheck="false"
              />
              {bankRecognition.status !== 'empty' && (
                <p className="bank-match" data-status={bankRecognition.status} role="status" aria-live="polite" aria-atomic="true">
                  <span className="status-dot" aria-hidden="true" />
                  <span className="bank-status-text">
                    {bankRecognition.status === 'pending'
                      ? `Prepoznata banka: unesite još ${bankRecognition.remaining} ${formatCroatianCharacterNoun(bankRecognition.remaining)} IBAN-a.`
                      : bankRecognition.status === 'recognized'
                        ? <>Prepoznata banka: <strong>{bankRecognition.bank.name}</strong> <span className="bank-code">VBDI {bankRecognition.bank.code}</span></>
                        : 'Prepoznata banka: banka nije prepoznata.'}
                  </span>
                </p>
              )}
            </div>

            <div className="form-actions">
              <button type="button" className="button button--quiet" onClick={moveBack}>← Natrag</button>
              <button type="button" className="button button--primary" onClick={moveNext}>Nastavi <span aria-hidden="true">→</span></button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="payment-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow">KORAK 3 OD 3</p>
                <h2 id="payment-title" tabIndex={-1} ref={(node) => { headingRefs.current[2] = node; }}>Podaci o plaćanju</h2>
                <p className="field-legend"><span aria-hidden="true">*</span> Obvezno polje</p>
              </div>
              <span className="section-icon" aria-hidden="true">03</span>
            </div>
            <div className="field-grid field-grid--payment">
              <Field id="amount" label="Iznos" required value={form.amount} onChange={(e) => updateForm('amount', e.target.value)} error={errors.amount} inputMode="decimal" maxLength={18} placeholder="npr. 125,50" autoComplete="off" />
              <div className="field field--readonly">
                <label id="currency-label" htmlFor="currency">Valuta</label>
                <input id="currency" name="currency" value="EUR" readOnly aria-describedby="currency-hint" />
                <small className="field__hint" id="currency-hint">Fiksna valuta HUB3A obrasca.</small>
              </div>
              <AutocompleteField
                id="purposeCode"
                label="Šifra namjene"
                value={form.purposeCode}
                options={purposeCodeOptions}
                getOptionSearchText={(item) => `${item.code} ${item.label}`}
                getOptionExactText={(item) => item.code}
                getOptionLabel={(item) => `${item.code} — ${item.label}`}
                onChange={(value) => updateForm('purposeCode', value.toUpperCase())}
                onSelect={(item) => updateForm('purposeCode', item.code)}
                error={errors.purposeCode}
                maxLength={80}
                placeholder="npr. COST ili troškovi"
                autoComplete="off"
                hint="Pretražite po šifri ili nazivu; u HUB3A zapis ulazi samo šifra. Prazno polje koristi COST."
              />
              <AutocompleteField
                id="model"
                label="Model poziva na broj"
                required
                value={form.model}
                options={PAYMENT_MODELS}
                getOptionSearchText={(item) => `${item.code} ${item.label}`}
                getOptionLabel={(item) => item.label}
                onChange={(value) => updateForm('model', value.toUpperCase())}
                onSelect={(item) => updateForm('model', item.code)}
                error={errors.model}
                maxLength={4}
                placeholder="HR00"
                autoComplete="off"
                hint="Odaberite model iz službenog pregleda HUB/FINA."
              />
              <Field
                id="reference"
                label="Poziv na broj"
                required={form.model !== 'HR99'}
                value={form.reference}
                onChange={(e) => updateForm('reference', e.target.value.replace(/\s/g, ''))}
                error={errors.reference}
                inputMode="text"
                placeholder={form.model === 'HR99' ? 'Nije predviđen za HR99' : 'npr. 12345-67890-1'}
                autoComplete="off"
                maxLength={22}
                disabled={form.model === 'HR99'}
                hint={form.model === 'HR99' ? 'Model HR99 ne koristi poziv na broj.' : 'Ako poziv ima više dijelova, odvojite ih crticom (-).'}
              />
            </div>
            <Field id="description" label="Opis plaćanja" required value={form.description} onChange={(e) => updateForm('description', e.target.value)} error={errors.description} maxLength={35} placeholder="Svrha ili opis plaćanja" autoComplete="off" />

            <div className="form-actions">
              <button type="button" className="button button--quiet" onClick={moveBack}>← Natrag</button>
              <button type="submit" className="button button--primary">Generiraj PDF417 <span aria-hidden="true">→</span></button>
            </div>
          </section>
        )}
      </form>

      {barcodeError && <p className="global-error" role="alert">{barcodeError}</p>}

      {barcodeData && (
        <section className="result-card" aria-labelledby="result-title">
          <div className="result-header">
            <div><p className="eyebrow">ZAPIS JE GENERIRAN</p><h2 id="result-title">PDF417 barkod</h2></div>
            <span className="result-status"><span className="status-dot" />Spremno</span>
          </div>
          <p className="result-intro">Barkod je generiran prema HUB3A strukturi. Prije korištenja provjerite da se podaci podudaraju s instrukcijama primatelja.</p>
          <div className="barcode-frame">
            <canvas ref={canvasRef} className="barcode-canvas" aria-label="Generirani PDF417 barkod" />
          </div>
          <div className="result-actions">
            <button type="button" className="button button--primary" onClick={downloadPng}>Preuzmi PNG</button>
            <button type="button" className="button button--secondary" onClick={copyRecord}>{copied ? 'Zapis kopiran ✓' : 'Kopiraj HUB3A zapis'}</button>
            <button type="button" className="button button--quiet" onClick={() => window.print()}>Ispis</button>
          </div>
          <div className="raw-data-toggle">
            <button type="button" className="text-button" aria-expanded={showRawData} onClick={() => setShowRawData((current) => !current)}>
              {showRawData ? 'Sakrij' : 'Prikaži'} sirovi HUB3A zapis
            </button>
            {showRawData && <pre className="raw-data">{barcodeData}</pre>}
          </div>
          <p className="result-footnote">U generiranom zapisu valuta je {form.currency}, a iznos je zapisan u centima. Barkod ne potvrđuje postojanje računa ni identitet primatelja.</p>
        </section>
      )}

      <footer className="page-footer">
        <span>HUB3A · PDF417 · EUR</span>
        <span className="privacy-note">Svi podaci obrasca i generirani PDF417 zapis obrađuju se isključivo u vašem pregledniku. Ne šalju se na poslužitelj niti se ondje pohranjuju.</span>
        <button type="button" className="text-button" onClick={reset}>Očisti obrazac</button>
      </footer>
    </main>
  );
}

export default App;
