import { useState } from "react";
import "./DemoModal.css";

const initialFormData = {
  fullName: "",
  email: "",
  company: "",
  country: "",
  city: "",
  propertyType: "",
  roomCount: "",
  currentPms: "",
  phone: "",
  message: "",
  contactConsent: false,
  whatsappConsent: false,
};

const propertyTypes = ["Hotel", "Motel", "Resort", "Hospitality Group"];

export default function DemoModal({ isOpen, onClose }) {
  const [formData, setFormData] = useState(initialFormData);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
    setSubmissionError("");
    if (errors[name]) {
      setErrors((previous) => ({ ...previous, [name]: "" }));
    }
  };

  const validateForm = () => {
    const nextErrors = {};
    for (const [field, label] of [
      ["fullName", "Contact name"],
      ["email", "Business email"],
      ["company", "Company / property name"],
      ["country", "Country"],
      ["city", "City"],
      ["propertyType", "Property type"],
      ["roomCount", "Number of rooms"],
    ]) {
      if (!formData[field].trim()) nextErrors[field] = `${label} is required.`;
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      nextErrors.email = "Please enter a valid business email.";
    }
    if (formData.roomCount && (!/^\d+$/.test(formData.roomCount) || Number(formData.roomCount) < 1)) {
      nextErrors.roomCount = "Enter a positive whole number of rooms.";
    }
    if (!formData.contactConsent) {
      nextErrors.contactConsent = "Consent to be contacted is required.";
    }
    if (formData.whatsappConsent && !formData.phone.trim()) {
      nextErrors.phone = "Enter a phone number to opt in to WhatsApp communication.";
    }
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const nextErrors = validateForm();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setSubmissionError("");
      return;
    }

    setIsSubmitting(true);
    setSubmissionError("");
    setErrors({});

    try {
      const response = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        if (result?.fields && typeof result.fields === "object") {
          setErrors(result.fields);
        }
        setSubmissionError(
          typeof result?.error === "string"
            ? result.error
            : "We couldn't send your request. Please try again."
        );
        return;
      }

      setSubmitted(true);
      setTimeout(() => {
        setFormData(initialFormData);
        setSubmitted(false);
        onClose();
      }, 3000);
    } catch {
      setSubmissionError("We couldn't send your request. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const fieldError = (name) => errors[name] && (
    <span className="error-message" id={`${name}-error`}>{errors[name]}</span>
  );
  const errorProps = (name) => ({
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
    className: errors[name] ? "error" : "",
  });

  return (
    <div className="demo-modal-overlay" onClick={onClose}>
      <div className="demo-modal-content" onClick={(event) => event.stopPropagation()}>
        <button className="demo-modal-close" onClick={onClose} aria-label="Close modal">×</button>

        {!submitted ? (
          <>
            <div className="demo-modal-header">
              <h2>Request a Guided Demo</h2>
              <p>Tell us about your property and how to reach you.</p>
            </div>

            <form onSubmit={handleSubmit} className="demo-form" aria-busy={isSubmitting} noValidate>
              <div className="form-group">
                <label htmlFor="fullName">Contact Name *</label>
                <input id="fullName" name="fullName" type="text" autoComplete="name" maxLength="120"
                  placeholder="Your name" value={formData.fullName} onChange={handleChange} {...errorProps("fullName")} />
                {fieldError("fullName")}
              </div>

              <div className="form-group">
                <label htmlFor="email">Business Email *</label>
                <input id="email" name="email" type="email" autoComplete="email" maxLength="254"
                  placeholder="you@company.com" value={formData.email} onChange={handleChange} {...errorProps("email")} />
                {fieldError("email")}
              </div>

              <div className="form-group">
                <label htmlFor="company">Company / Property Name *</label>
                <input id="company" name="company" type="text" autoComplete="organization" maxLength="160"
                  placeholder="Company or property name" value={formData.company} onChange={handleChange} {...errorProps("company")} />
                {fieldError("company")}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="country">Country *</label>
                  <input id="country" name="country" type="text" autoComplete="country-name" maxLength="100"
                    value={formData.country} onChange={handleChange} {...errorProps("country")} />
                  {fieldError("country")}
                </div>
                <div className="form-group">
                  <label htmlFor="city">City *</label>
                  <input id="city" name="city" type="text" autoComplete="address-level2" maxLength="100"
                    value={formData.city} onChange={handleChange} {...errorProps("city")} />
                  {fieldError("city")}
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="propertyType">Property Type *</label>
                  <select id="propertyType" name="propertyType" value={formData.propertyType}
                    onChange={handleChange} {...errorProps("propertyType")}>
                    <option value="">Select property type</option>
                    {propertyTypes.map((propertyType) => (
                      <option key={propertyType} value={propertyType}>{propertyType}</option>
                    ))}
                  </select>
                  {fieldError("propertyType")}
                </div>
                <div className="form-group">
                  <label htmlFor="roomCount">Number of Rooms *</label>
                  <input id="roomCount" name="roomCount" type="number" min="1" step="1" inputMode="numeric"
                    placeholder="e.g., 80" value={formData.roomCount} onChange={handleChange} {...errorProps("roomCount")} />
                  {fieldError("roomCount")}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="currentPms">Current PMS (Optional)</label>
                <input id="currentPms" name="currentPms" type="text" maxLength="160"
                  placeholder="Name of your current PMS, if applicable" value={formData.currentPms}
                  onChange={handleChange} {...errorProps("currentPms")} />
                {fieldError("currentPms")}
              </div>

              <div className="form-group">
                <label htmlFor="phone">Phone Number (Optional)</label>
                <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength="40"
                  placeholder="Include country code" value={formData.phone} onChange={handleChange} {...errorProps("phone")} />
                {fieldError("phone")}
              </div>

              <div className="form-group">
                <label htmlFor="message">Message (Optional)</label>
                <textarea id="message" name="message" rows="4" maxLength="2000"
                  placeholder="Tell us anything else about your request" value={formData.message}
                  onChange={handleChange} {...errorProps("message")} />
                {fieldError("message")}
              </div>

              <fieldset className="demo-consent-group">
                <legend>Contact Preferences</legend>
                <label className="demo-consent-option" htmlFor="contactConsent">
                  <input id="contactConsent" name="contactConsent" type="checkbox"
                    checked={formData.contactConsent} onChange={handleChange}
                    aria-invalid={Boolean(errors.contactConsent)}
                    aria-describedby={errors.contactConsent ? "contactConsent-error" : undefined} />
                  <span>I agree that EZinn may contact me about this demo request. *</span>
                </label>
                {fieldError("contactConsent")}
                <label className="demo-consent-option" htmlFor="whatsappConsent">
                  <input id="whatsappConsent" name="whatsappConsent" type="checkbox"
                    checked={formData.whatsappConsent} onChange={handleChange}
                    aria-invalid={Boolean(errors.whatsappConsent)}
                    aria-describedby={errors.whatsappConsent ? "whatsappConsent-error" : undefined} />
                  <span>I agree to be contacted by WhatsApp (optional).</span>
                </label>
                {fieldError("whatsappConsent")}
              </fieldset>

              {submissionError && <p className="demo-submit-error" role="alert">{submissionError}</p>}

              <button type="submit" className="btn btn-primary demo-submit-button" disabled={isSubmitting}>
                {isSubmitting ? "Sending..." : "Submit Request"}
              </button>
            </form>
          </>
        ) : (
          <div className="demo-success-state">
            <div className="success-icon">✓</div>
            <h3>Request Received</h3>
            <p>Your demo request has been received and is pending EZinn review.</p>
            <p className="email-confirmation">We’ll use this email to contact you: <strong>{formData.email}</strong></p>
          </div>
        )}
      </div>
    </div>
  );
}
