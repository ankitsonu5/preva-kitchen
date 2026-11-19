"use client";
import { useState } from 'react';
import Link from 'next/link';
import SvgIcon from '../SvgIcon';
import { showError, showSuccess, showWarning } from '../../lib/swal';

const API = '/api';

export default function NewsletterSection() {
  const [email, setEmail] = useState('');
  const [hasConsent, setHasConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [hasConsentError, setHasConsentError] = useState(false);
  const [errorText, setErrorText] = useState('Enter a valid email address.');
  const [isSuccess, setIsSuccess] = useState(false);

  const isValidEmail = (val) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setEmail(val);
    if (hasError && isValidEmail(val)) {
      setHasError(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = email.trim();

    if (!isValidEmail(trimmed)) {
      setHasError(true);
      setErrorText('Enter a valid email address.');
      showWarning('Check your email', 'Enter a valid email address to subscribe.');
      return;
    }

    if (!hasConsent) {
      setHasConsentError(true);
      showWarning('Please confirm', 'Agree to receive email updates to join the list.');
      return;
    }

    setHasError(false);
    setHasConsentError(false);
    setLoading(true);

    try {
      const res = await fetch(`${API}/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, pageUrl: window.location.href, consent: true })
      });

      if (res.ok) {
        setIsSuccess(true);
        setEmail('');
        setHasConsent(false);
        showSuccess("You're on the list", 'Thanks for subscribing to Preva Kitchen updates.');
      } else {
        setHasError(true);
        setErrorText('Subscription failed. Please try again.');
        showError('Subscription failed', 'Please try again in a moment.');
      }
    } catch (err) {
      console.error(err);
      setHasError(true);
      setErrorText('Network error. Please try again.');
      showError('Connection problem', 'We could not reach the kitchen. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="newsletter" className="newsletter-section-outer">
      <div className="container relative-z2">
        <div className="nl-card">
          <span className="nl-eyebrow">Stay Connected With Preva Kitchen</span>
          <h2 className="nl-title">Subscribe to Our Newsletter</h2>
          
          {!isSuccess && (
            <p className="nl-sub" id="nlSub">
              Be the first to know about our latest menu additions, exclusive offers, and delicious updates.
            </p>
          )}

          {!isSuccess ? (
            <div className="nl-form-wrap" id="nlFormWrap">
              <form className="nl-form" id="nlForm" onSubmit={handleSubmit} noValidate>
                <div className="nl-input-wrap">
                  <input
                    type="email"
                    className={`nl-input ${hasError ? 'error' : ''}`}
                    id="nlEmail"
                    placeholder="Your email address"
                    aria-label="Your email address"
                    aria-invalid={hasError}
                    aria-describedby={hasError ? 'nlError' : undefined}
                    value={email}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <button
                  type="submit"
                  className={`nl-btn ${loading ? 'loading' : ''}`}
                  id="nlBtn"
                  disabled={loading}
                >
                  <span className="btn-label">Join now</span>
                  <span className="arrow"><SvgIcon name="arrow-right" size={17} /></span>
                  <span className="nl-spinner"></span>
                </button>
                <div className="nl-consent">
                  <input
                    id="nlConsent"
                    type="checkbox"
                    checked={hasConsent}
                    onChange={(event) => {
                      setHasConsent(event.target.checked);
                      if (event.target.checked) setHasConsentError(false);
                    }}
                    aria-invalid={hasConsentError}
                    aria-describedby={hasConsentError ? 'nlConsentError' : undefined}
                    required
                  />
                  <label htmlFor="nlConsent">
                    I agree to receive marketing emails from Preva Kitchen.
                  </label>
                  <Link href="/privacy-policy">Privacy Policy ↗</Link>
                </div>
              </form>
              {hasError && (
                <p className="nl-error-msg show" id="nlError" role="alert">
                  {errorText}
                </p>
              )}
              {hasConsentError && (
                <p className="nl-error-msg show" id="nlConsentError" role="alert">
                  Please agree to receive email updates before subscribing.
                </p>
              )}
            </div>
          ) : (
            <div className="nl-success show" id="nlSuccess">
              <div className="check">
                <SvgIcon name="check" size={22} strokeWidth={2.5} />
              </div>
              <h3>You're on the list</h3>
              <p>Thanks for signing up for updates from Preva Kitchen.</p>
            </div>
          )}

        </div>
      </div>
    </section>
  );
}
