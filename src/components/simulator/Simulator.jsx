import { useEffect, useRef, useState } from "react";
import "./Simulator.css";
import {
  calculateExtendedDepartureDate,
  calculateStayExtensionCharge,
  getReservationBalance,
  getManagerOverview,
  getNextAssistanceTicketId,
  getStayExtensionAvailability,
  simulatorActions,
} from "./simulatorState";
import { SimulatorStateProvider } from "./SimulatorStateProvider";
import { useSimulatorState } from "./simulatorContext";

const checkInSteps = [
  { id: "checkin-lookup", label: "Find Stay" },
  { id: "checkin-verify", label: "Verify Guest" },
  { id: "checkin-details", label: "Review Stay" },
  { id: "checkin-payment", label: "Payment" },
  { id: "checkin-room", label: "Room & Key" },
  { id: "checkin-success", label: "Confirmation" },
];

const checkOutSteps = [
  { id: "checkout-lookup", label: "Find your stay" },
  { id: "checkout-summary", label: "Review folio" },
  { id: "checkout-payment", label: "Settle balance" },
  { id: "checkout-departure", label: "Confirm departure" },
  { id: "checkout-receipt", label: "Receipt" },
];

const extendStaySteps = [
  { id: "extend-lookup", label: "Find Stay" },
  { id: "extend-request", label: "Request Nights" },
  { id: "extend-availability", label: "Availability" },
  { id: "extend-review", label: "Review Stay" },
  { id: "extend-payment", label: "Payment" },
  { id: "extend-confirmation", label: "Confirmation" },
];

const needHelpSteps = [
  { id: "help-lookup", label: "Identify Stay" },
  { id: "help-issue", label: "Describe Issue" },
  { id: "help-review", label: "Review Request" },
  { id: "help-confirmation", label: "Confirmation" },
];

const assistanceCategories = [
  { id: "booking", label: "Booking" },
  { id: "payment", label: "Payment" },
  { id: "room-key", label: "Room key" },
  { id: "other", label: "Other request" },
];

const paymentMethods = [
  { id: "card", label: "Card payment", detail: "Demonstration only · no charge" },
  { id: "wallet", label: "Digital wallet", detail: "Demonstration only · no charge" },
];

function formatDate(value) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function findByConfirmation(reservations, confirmationNumber) {
  const normalizedNumber = confirmationNumber.trim().toUpperCase();
  return reservations.find(
    (reservation) => reservation.confirmationNumber === normalizedNumber
  );
}

function SimulatorHeader({ journey, onRestart, isBusy }) {
  return (
    <header className="sim-header">
      <div className="sim-brand" aria-label="EZinn self-service kiosk">
        <img src="/logo.png" alt="EZinn" />
      </div>
      <div className="sim-header-context">
        <span className="sim-header-title">Self-service kiosk</span>
        <span className="sim-demo-badge">DEMO MODE</span>
      </div>
      {journey ? (
        <button
          className="sim-text-button sim-header-action"
          type="button"
          onClick={onRestart}
          disabled={isBusy}
        >
          Start over
        </button>
      ) : (
        <span className="sim-header-spacer" aria-hidden="true" />
      )}
    </header>
  );
}

function ProgressIndicator({ steps, currentStep }) {
  if (!steps) return null;

  const currentIndex = steps.findIndex((step) => step.id === currentStep);
  const progress = ((currentIndex + 1) / steps.length) * 100;

  return (
    <nav className="sim-progress" aria-label="Journey progress">
      <div
        className="sim-progress-track"
        role="progressbar"
        aria-valuemin="1"
        aria-valuemax={steps.length}
        aria-valuenow={currentIndex + 1}
        aria-valuetext={`Step ${currentIndex + 1} of ${steps.length}: ${steps[currentIndex]?.label}`}
      >
        <span className="sim-progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <ol className="sim-progress-labels">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className={index === currentIndex ? "is-current" : index < currentIndex ? "is-complete" : ""}
            aria-current={index === currentIndex ? "step" : undefined}
          >
            <span className="sim-progress-number">{index < currentIndex ? "✓" : index + 1}</span>
            <span className="sim-progress-label">{step.label}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Screen({ title, description, children }) {
  return (
    <section className="sim-screen" aria-labelledby="sim-screen-title">
      <div className="sim-screen-heading">
        <h1 id="sim-screen-title" tabIndex="-1">{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </section>
  );
}

function FormField({ id, label, error, ...inputProps }) {
  return (
    <div className="sim-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...inputProps}
      />
      {error && <span className="sim-field-error" id={`${id}-error`} role="alert">{error}</span>}
    </div>
  );
}

function GuestAndStayDetails({ reservation }) {
  return (
    <dl className="sim-detail-grid">
      <div><dt>Guest</dt><dd>{reservation.guestName}</dd></div>
      <div><dt>Booking reference</dt><dd>{reservation.confirmationNumber}</dd></div>
      <div><dt>Check-in</dt><dd>{formatDate(reservation.checkIn)}</dd></div>
      <div><dt>Check-out</dt><dd>{formatDate(reservation.checkOut)}</dd></div>
      <div><dt>Guests</dt><dd>{reservation.guestCount}</dd></div>
      <div><dt>Room type</dt><dd>{reservation.roomType}</dd></div>
      {reservation.roomNumber && <div><dt>Room</dt><dd>{reservation.roomNumber}</dd></div>}
    </dl>
  );
}

function ChargeList({ charges, total }) {
  return (
    <div className="sim-charge-list">
      {charges.map((charge) => (
        <div className="sim-charge-row" key={charge.description}>
          <span>{charge.description}</span>
          <span>{formatCurrency(charge.amount)}</span>
        </div>
      ))}
      <div className="sim-charge-row sim-charge-total">
        <span>Total</span>
        <span>{formatCurrency(total)}</span>
      </div>
    </div>
  );
}

function formatStatus(status) {
  return status.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ManagerDashboard({ state, onReturn }) {
  const overview = getManagerOverview(state);
  const guestNameFor = (confirmationNumber) =>
    overview.reservations.find(
      (reservation) => reservation.confirmationNumber === confirmationNumber
    )?.guestName ?? "Sample guest";
  const categories = {
    booking: "Booking",
    payment: "Payment",
    "room-key": "Room key",
    other: "Other request",
  };
  const metrics = [
    { label: "Sample reservations", value: overview.totalSampleReservations },
    { label: "Occupied rooms", value: overview.occupiedRooms },
    { label: "Available rooms", value: overview.availableRooms },
    { label: "Pending help tickets", value: overview.pendingAssistanceTickets },
    { label: "Outstanding sample balances", value: formatCurrency(overview.outstandingBalance) },
  ];

  return (
    <section className="sim-screen sim-manager-screen" aria-labelledby="sim-screen-title">
      <div className="sim-screen-heading">
        <span className="sim-overline">PRIVATE SIMULATOR · MANAGER VIEW</span>
        <h1 id="sim-screen-title" tabIndex="-1">Operational overview</h1>
        <p>Illustrative activity from the shared fictional simulator session.</p>
      </div>
      <div className="sim-demo-notice" role="note">
        <span className="sim-notice-icon" aria-hidden="true">i</span>
        <p>Sample data only. This view does not show live property inventory, real guest activity, or real transactions.</p>
      </div>

      <section className="sim-manager-section" aria-labelledby="manager-overview-heading">
        <h2 id="manager-overview-heading">Overview</h2>
        <div className="sim-manager-metrics">
          {metrics.map((metric) => (
            <article className="sim-manager-metric" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
            </article>
          ))}
        </div>
      </section>

      <section className="sim-manager-section" aria-labelledby="manager-reservations-heading">
        <h2 id="manager-reservations-heading">Reservations</h2>
        <div className="sim-manager-record-list">
          {overview.reservations.map((reservation) => {
            const extensionNights = reservation.extensions
              .filter((extension) => extension.status === "confirmed")
              .reduce((sum, extension) => sum + extension.additionalNights, 0);
            const completedChanges = [];
            if (reservation.checkInStatus === "checked-in") {
              completedChanges.push("Check-in completed");
            }
            if (extensionNights > 0) {
              completedChanges.push(
                `Extended by ${extensionNights} ${extensionNights === 1 ? "night" : "nights"}`
              );
            }
            if (reservation.checkOutStatus === "checked-out") {
              completedChanges.push("Departure completed");
            }
            return (
              <article className="sim-manager-record" key={reservation.confirmationNumber}>
                <div className="sim-manager-record-heading">
                  <div>
                    <strong>{reservation.guestName}</strong>
                    <span>{reservation.confirmationNumber}</span>
                  </div>
                  <span className={`sim-manager-status is-${reservation.reservationStatus}`}>
                    {formatStatus(reservation.reservationStatus)}
                  </span>
                </div>
                <dl className="sim-manager-details">
                  <div><dt>Room</dt><dd>{reservation.roomNumber ?? "Not assigned"}</dd></div>
                  <div><dt>Check-in</dt><dd>{formatDate(reservation.checkIn)}</dd></div>
                  <div><dt>Current check-out</dt><dd>{formatDate(reservation.checkOut)}</dd></div>
                  <div><dt>Outstanding sample balance</dt><dd>{formatCurrency(reservation.outstandingBalance)}</dd></div>
                </dl>
                <div className="sim-manager-record-note">
                  {completedChanges.length
                    ? `${completedChanges.join(" · ")} in this simulation.`
                    : "No completed stay changes in this session."}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="sim-manager-section" aria-labelledby="manager-transactions-heading">
        <h2 id="manager-transactions-heading">Simulated transactions</h2>
        {overview.transactions.length ? (
          <div className="sim-manager-record-list">
            {overview.transactions.map((transaction) => (
              <article className="sim-manager-record sim-manager-transaction" key={transaction.id}>
                <div className="sim-manager-record-heading">
                  <div>
                    <strong>{guestNameFor(transaction.reservationId)}</strong>
                    <span>{transaction.reservationId} · {formatStatus(transaction.type ?? "payment")}</span>
                  </div>
                  <span className={`sim-manager-status is-${transaction.status}`}>
                    {formatStatus(transaction.status)}
                  </span>
                </div>
                <dl className="sim-manager-details">
                  <div><dt>Amount</dt><dd>{formatCurrency(transaction.amount)}</dd></div>
                  <div><dt>Method</dt><dd>{formatStatus(transaction.method ?? "not specified")}</dd></div>
                  <div><dt>Record</dt><dd>{transaction.id}</dd></div>
                </dl>
                <span className="sim-manager-simulated-label">SIMULATED · NO REAL PAYMENT</span>
              </article>
            ))}
          </div>
        ) : (
          <p className="sim-manager-empty">No sample transactions recorded in this session.</p>
        )}
      </section>

      <section className="sim-manager-section" aria-labelledby="manager-tickets-heading">
        <h2 id="manager-tickets-heading">Assistance tickets</h2>
        {overview.assistanceTickets.length ? (
          <div className="sim-manager-record-list">
            {overview.assistanceTickets.map((ticket) => (
              <article className="sim-manager-record" key={ticket.id}>
                <div className="sim-manager-record-heading">
                  <div>
                    <strong>{ticket.id} · {ticket.guestName}</strong>
                    <span>{ticket.reservationId} · {categories[ticket.category] ?? "Other request"}</span>
                  </div>
                  <span className={`sim-manager-status is-${ticket.status}`}>
                    {formatStatus(ticket.status)}
                  </span>
                </div>
                <p className="sim-manager-ticket-description">{ticket.description}</p>
                {ticket.createdAt && (
                  <time className="sim-manager-record-note" dateTime={ticket.createdAt}>
                    Created {new Intl.DateTimeFormat("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(ticket.createdAt))}
                  </time>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="sim-manager-empty">No assistance tickets in this session.</p>
        )}
      </section>

      <section className="sim-manager-section" aria-labelledby="manager-rooms-heading">
        <h2 id="manager-rooms-heading">Sample room status</h2>
        <div className="sim-manager-room-list">
          {overview.rooms.map((room) => (
            <article className="sim-manager-room" key={room.roomNumber}>
              <div>
                <strong>Room {room.roomNumber}</strong>
                <span>{room.roomType}</span>
              </div>
              <span className={`sim-manager-status is-room-${room.status}`}>
                {formatStatus(room.status)}
              </span>
            </article>
          ))}
        </div>
        <p className="sim-manager-empty">Room statuses are derived from sample simulator actions, not live hotel inventory.</p>
      </section>

      <section className="sim-manager-section" aria-labelledby="manager-kiosk-heading">
        <h2 id="manager-kiosk-heading">Kiosk status</h2>
        <article className="sim-manager-room">
          <div>
            <strong>Sample kiosk</strong>
            <span>{overview.kiosk.alerts.length} sample alerts</span>
          </div>
          <span className={`sim-manager-status is-room-${overview.kiosk.status}`}>
            {formatStatus(overview.kiosk.status)}
          </span>
        </article>
      </section>

      <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={onReturn}>
        Return to guest journeys
      </button>
    </section>
  );
}

function JourneyActions({ onBack, backLabel = "Back", disabled = false, children }) {
  return (
    <div className="sim-actions">
      {onBack && (
        <button
          className="sim-button sim-button-secondary"
          type="button"
          onClick={onBack}
          disabled={disabled}
        >
          <span aria-hidden="true">←</span> {backLabel}
        </button>
      )}
      {children}
    </div>
  );
}

function SimulatorSession({ onExit }) {
  const { state, dispatch } = useSimulatorState();
  const { reservations } = state;
  const [step, setStep] = useState("welcome");
  const [confirmationNumber, setConfirmationNumber] = useState("");
  const [lastName, setLastName] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [checkoutReference, setCheckoutReference] = useState("");
  const [selectedConfirmationNumber, setSelectedConfirmationNumber] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [extensionNights, setExtensionNights] = useState("1");
  const [extensionAvailabilityChecked, setExtensionAvailabilityChecked] = useState(false);
  const [assistanceCategory, setAssistanceCategory] = useState("");
  const [assistanceDescription, setAssistanceDescription] = useState("");
  const [selectedAssistanceTicketId, setSelectedAssistanceTicketId] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [demoMessage, setDemoMessage] = useState("");
  const [paymentFeedback, setPaymentFeedback] = useState("");
  const [roomAssignmentConfirmed, setRoomAssignmentConfirmed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const mountedRef = useRef(true);
  const previousStepRef = useRef(step);
  const demoReservation = reservations[0];
  const reservation = reservations.find(
    (item) => item.confirmationNumber === selectedConfirmationNumber
  ) ?? null;

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (previousStepRef.current !== step) {
      document.getElementById("sim-screen-title")?.focus();
      previousStepRef.current = step;
    }
  }, [step]);

  const journey = step.startsWith("checkin")
    ? "checkin"
    : step.startsWith("checkout")
      ? "checkout"
      : step.startsWith("extend")
        ? "extend"
        : step.startsWith("help")
          ? "help"
          : step === "manager-view"
            ? "manager"
      : null;
  const progressSteps = journey === "checkin"
    ? checkInSteps
    : journey === "checkout"
      ? checkOutSteps
      : journey === "extend"
        ? extendStaySteps
        : journey === "help"
          ? needHelpSteps
        : null;
  const assistanceTicket = state.assistanceTickets.find(
    (ticket) => ticket.id === selectedAssistanceTicketId
  ) ?? null;
  const total = reservation?.charges.reduce((sum, charge) => sum + charge.amount, 0) ?? 0;
  const checkOutBalance = reservation
    ? getReservationBalance(state, reservation.confirmationNumber)
    : null;
  const requestedExtensionNights = Number(extensionNights);
  const extensionAvailability = reservation
    ? getStayExtensionAvailability(state, reservation.confirmationNumber, requestedExtensionNights)
    : null;
  const extensionCharge = reservation
    ? calculateStayExtensionCharge(reservation, requestedExtensionNights)
    : null;
  const extendedDepartureDate = reservation
    ? calculateExtendedDepartureDate(reservation.checkOut, requestedExtensionNights)
    : null;

  const resetJourney = () => {
    setIsBusy(false);
    setErrorMessage("");
    setConfirmationNumber("");
    setLastName("");
    setRoomNumber("");
    setCheckoutReference("");
    setSelectedConfirmationNumber(null);
    setPaymentMethod("");
    setPaymentFeedback("");
    setExtensionNights("1");
    setExtensionAvailabilityChecked(false);
    setAssistanceCategory("");
    setAssistanceDescription("");
    setSelectedAssistanceTicketId(null);
    setRoomAssignmentConfirmed(false);
    setStep("welcome");
  };

  const goTo = (nextStep) => {
    setErrorMessage("");
    setDemoMessage("");
    setStep(nextStep);
  };

  const loadDemoCheckIn = () => {
    setConfirmationNumber(demoReservation.confirmationNumber);
    setLastName(demoReservation.lastName);
    setErrorMessage("");
    setDemoMessage("Sample booking details loaded. This is a demonstration.");
  };

  const loadDemoCheckOut = () => {
    setRoomNumber(demoReservation.roomNumber);
    setCheckoutReference(demoReservation.confirmationNumber);
    setErrorMessage("");
    setDemoMessage("Sample stay details loaded. This is a demonstration.");
  };

  const loadDemoExtendStay = () => {
    setConfirmationNumber(demoReservation.confirmationNumber);
    setLastName(demoReservation.lastName);
    setErrorMessage("");
    setDemoMessage("Sample booking details loaded. This is a fictional demonstration.");
  };

  const loadDemoNeedHelp = () => {
    setConfirmationNumber(demoReservation.confirmationNumber);
    setLastName(demoReservation.lastName);
    setErrorMessage("");
    setDemoMessage("Sample booking details loaded. This is a fictional demonstration.");
  };

  const simulateProcessing = () => new Promise((resolve) => window.setTimeout(resolve, 450));

  const handleCheckInSearch = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    const enteredConfirmation = confirmationNumber.trim();
    const enteredLastName = lastName.trim();
    if (!enteredConfirmation || !enteredLastName) {
      setErrorMessage("Enter both your confirmation number and the guest’s last name.");
      return;
    }

    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);

    const match = findByConfirmation(reservations, enteredConfirmation);
    if (!match) {
      setErrorMessage("We couldn’t find a reservation with that confirmation number. Check it and try again.");
      return;
    }
    if (match.lastName.toLowerCase() !== enteredLastName.toLowerCase()) {
      setErrorMessage("That last name doesn’t match this reservation. Check the spelling and try again.");
      return;
    }
    setSelectedConfirmationNumber(match.confirmationNumber);
    setRoomAssignmentConfirmed(false);
    setPaymentFeedback("");
    goTo("checkin-verify");
  };

  const handleCheckOutSearch = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setPaymentMethod("");
    setPaymentFeedback("");
    const enteredRoom = roomNumber.trim();
    const enteredConfirmation = checkoutReference.trim();
    if (!enteredRoom && !enteredConfirmation) {
      setErrorMessage("Enter a room number or booking reference to find your stay.");
      return;
    }

    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);

    const match = enteredConfirmation ? findByConfirmation(reservations, enteredConfirmation) : null;
    if (enteredConfirmation && !match) {
      setErrorMessage("We couldn’t find a stay with that booking reference. Check it and try again.");
      return;
    }
    if (match?.checkOutStatus === "checked-out") {
      setErrorMessage("This sample stay has already been checked out.");
      return;
    }
    if (enteredRoom && match && match.roomNumber !== enteredRoom) {
      setErrorMessage("That room number doesn’t match this booking reference.");
      return;
    }
    if (enteredRoom && !match) {
      const roomMatch = reservations.find((stay) => stay.roomNumber === enteredRoom);
      if (!roomMatch) {
        setErrorMessage("We couldn’t find a stay for that room number. Check it and try again.");
        return;
      }
      if (roomMatch.checkOutStatus === "checked-out") {
        setErrorMessage("This sample stay has already been checked out.");
        return;
      }
      setSelectedConfirmationNumber(roomMatch.confirmationNumber);
      goTo("checkout-summary");
      return;
    }

    setSelectedConfirmationNumber(match.confirmationNumber);
    goTo("checkout-summary");
  };

  const handleExtendStaySearch = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setPaymentMethod("");
    setPaymentFeedback("");
    setExtensionAvailabilityChecked(false);
    const enteredConfirmation = confirmationNumber.trim();
    const enteredLastName = lastName.trim();
    if (!enteredConfirmation || !enteredLastName) {
      setErrorMessage("Enter both your confirmation number and the guest’s last name.");
      return;
    }

    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);

    const match = findByConfirmation(reservations, enteredConfirmation);
    if (!match) {
      setErrorMessage("We couldn’t find a reservation with that confirmation number. Check it and try again.");
      return;
    }
    if (match.lastName.toLowerCase() !== enteredLastName.toLowerCase()) {
      setErrorMessage("That last name doesn’t match this reservation. Check the spelling and try again.");
      return;
    }
    if (match.checkOutStatus === "checked-out") {
      setErrorMessage("This sample stay has already been checked out and cannot be extended.");
      return;
    }

    setSelectedConfirmationNumber(match.confirmationNumber);
    setExtensionNights("1");
    goTo("extend-request");
  };

  const handleNeedHelpSearch = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    const enteredConfirmation = confirmationNumber.trim();
    const enteredLastName = lastName.trim();
    if (!enteredConfirmation || !enteredLastName) {
      setErrorMessage("Enter both your confirmation number and the guest’s last name.");
      return;
    }

    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);

    const match = findByConfirmation(reservations, enteredConfirmation);
    if (!match) {
      setErrorMessage("We couldn’t find a reservation with that confirmation number. Check it and try again.");
      return;
    }
    if (match.lastName.toLowerCase() !== enteredLastName.toLowerCase()) {
      setErrorMessage("That last name doesn’t match this reservation. Check the spelling and try again.");
      return;
    }

    setSelectedConfirmationNumber(match.confirmationNumber);
    setAssistanceCategory("");
    setAssistanceDescription("");
    goTo("help-issue");
  };

  const handleAssistanceDetailsSubmit = (event) => {
    event.preventDefault();
    setErrorMessage("");
    if (!assistanceCategory) {
      setErrorMessage("Choose the issue you need help with.");
      return;
    }
    if (!assistanceDescription.trim()) {
      setErrorMessage("Enter a short description of the issue.");
      return;
    }
    if (assistanceDescription.trim().length > 300) {
      setErrorMessage("Keep the description to 300 characters or fewer.");
      return;
    }
    goTo("help-review");
  };

  const submitAssistanceRequest = () => {
    if (!reservation || !assistanceCategory || !assistanceDescription.trim()) return;

    const ticketId = getNextAssistanceTicketId(state.assistanceTickets);
    dispatch({
      type: simulatorActions.createAssistanceTicket,
      ticket: {
        id: ticketId,
        reservationId: reservation.confirmationNumber,
        guestName: reservation.guestName,
        category: assistanceCategory,
        description: assistanceDescription.trim(),
        createdAt: new Date().toISOString(),
      },
    });
    setSelectedAssistanceTicketId(ticketId);
    goTo("help-confirmation");
  };

  const handleVerification = async () => {
    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);
    dispatch({
      type: simulatorActions.recordCheckInVerification,
      confirmationNumber: reservation.confirmationNumber,
    });
    goTo("checkin-details");
  };

  const handleCheckInPayment = async (outcome) => {
    if (!paymentMethod || !reservation || isBusy) return;

    setPaymentFeedback("");
    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);

    dispatch({
      type: simulatorActions.recordCheckInPayment,
      confirmationNumber: reservation.confirmationNumber,
      outcome,
      method: paymentMethod,
      amount: total,
      id: `${reservation.confirmationNumber}-checkin-${state.transactions.length + 1}`,
    });

    if (outcome === "approved") {
      setPaymentFeedback("Payment approved in this simulation. No real payment was processed.");
      goTo("checkin-room");
    } else if (outcome === "declined") {
      setPaymentFeedback("This simulated payment was declined. Check-in is not complete. Try again or request staff assistance.");
    } else {
      setPaymentFeedback("Staff assistance has been requested in this simulation. Payment is not approved and check-in is not complete.");
    }
  };

  const confirmSampleRoom = () => {
    if (!reservation) return;
    dispatch({
      type: simulatorActions.assignRoom,
      confirmationNumber: reservation.confirmationNumber,
      roomNumber: reservation.roomNumber,
      roomType: reservation.roomType,
    });
    setRoomAssignmentConfirmed(true);
  };

  const issueDemoKey = () => {
    if (!reservation) return;
    dispatch({
      type: simulatorActions.issueDemoKey,
      confirmationNumber: reservation.confirmationNumber,
    });
    completeCheckIn();
    goTo("checkin-success");
  };

  const completeCheckIn = () => {
    if (!reservation) return;
    dispatch({
      type: simulatorActions.completeCheckIn,
      confirmationNumber: reservation.confirmationNumber,
    });
  };

  const handleCheckOutPayment = async (outcome) => {
    setErrorMessage("");
    if (!reservation || !checkOutBalance || isBusy) return;
    if (checkOutBalance.outstandingBalance <= 0) {
      goTo("checkout-departure");
      return;
    }
    if (!paymentMethod) {
      setErrorMessage("Choose a payment option to continue.");
      return;
    }
    setPaymentFeedback("");
    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);
    dispatch({
      type: simulatorActions.recordCheckOutPayment,
      confirmationNumber: reservation.confirmationNumber,
      outcome,
      method: paymentMethod,
      amount: checkOutBalance.outstandingBalance,
      id: `${reservation.confirmationNumber}-checkout-${state.transactions.length + 1}`,
    });

    if (outcome === "approved") {
      setPaymentFeedback("The outstanding balance was approved in this simulation. No real payment was processed.");
      goTo("checkout-departure");
    } else if (outcome === "declined") {
      setPaymentFeedback("This simulated payment was declined. Departure is not confirmed. Try again or request staff assistance.");
    } else {
      setPaymentFeedback("Staff assistance has been requested in this simulation. The balance remains outstanding and departure is not confirmed.");
    }
  };

  const confirmCheckOut = () => {
    if (!reservation || checkOutBalance?.outstandingBalance > 0) return;
    dispatch({
      type: simulatorActions.completeCheckOut,
      confirmationNumber: reservation.confirmationNumber,
    });
    goTo("checkout-receipt");
  };

  const checkSampleAvailability = () => {
    setExtensionAvailabilityChecked(true);
  };

  const handleStayExtensionPayment = async (outcome) => {
    if (!paymentMethod || !reservation || !extensionAvailability?.available || !extensionCharge || isBusy) return;

    setPaymentFeedback("");
    setIsBusy(true);
    await simulateProcessing();
    if (!mountedRef.current) return;
    setIsBusy(false);

    dispatch({
      type: simulatorActions.processStayExtension,
      confirmationNumber: reservation.confirmationNumber,
      additionalNights: requestedExtensionNights,
      outcome,
      method: paymentMethod,
      id: `${reservation.confirmationNumber}-extension-${state.transactions.length + 1}`,
    });

    if (outcome === "approved") {
      setPaymentFeedback("The sample stay extension and payment were approved in this simulation. No real payment was processed.");
      goTo("extend-confirmation");
    } else if (outcome === "declined") {
      setPaymentFeedback("This simulated payment was declined. The departure date and stay have not changed. Try again or request staff assistance.");
    } else {
      setPaymentFeedback("Staff assistance has been selected in this simulation. The departure date and stay remain unchanged.");
    }
  };

  let screen;

  if (step === "welcome") {
    screen = (
      <Screen
        title="Welcome to EZinn"
        description="Experience seamless self-service hospitality"
      >
        <div className="sim-welcome-mark" aria-hidden="true">
          <span>e</span>
        </div>
        <p className="sim-welcome-note">Your stay, made effortless.</p>
        <div className="sim-journey-options">
          <button
            className="sim-journey-card"
            type="button"
            onClick={() => goTo("checkin-lookup")}
          >
            <span className="sim-journey-icon" aria-hidden="true">↗</span>
            <span className="sim-journey-title">CHECK IN</span>
            <span className="sim-journey-description">Welcome to your stay</span>
            <span className="sim-journey-arrow" aria-hidden="true">→</span>
          </button>
          <button
            className="sim-journey-card"
            type="button"
            onClick={() => goTo("checkout-lookup")}
          >
            <span className="sim-journey-icon sim-journey-icon-warm" aria-hidden="true">↙</span>
            <span className="sim-journey-title">CHECK OUT</span>
            <span className="sim-journey-description">Until next time</span>
            <span className="sim-journey-arrow" aria-hidden="true">→</span>
          </button>
          <button
            className="sim-journey-card"
            type="button"
            onClick={() => goTo("extend-lookup")}
          >
            <span className="sim-journey-icon" aria-hidden="true">↗</span>
            <span className="sim-journey-title">EXTEND STAY</span>
            <span className="sim-journey-description">Request extra nights</span>
            <span className="sim-journey-arrow" aria-hidden="true">→</span>
          </button>
          <button
            className="sim-journey-card"
            type="button"
            onClick={() => goTo("help-lookup")}
          >
            <span className="sim-journey-icon sim-journey-icon-warm" aria-hidden="true">?</span>
            <span className="sim-journey-title">NEED HELP</span>
            <span className="sim-journey-description">Request assistance with your stay</span>
            <span className="sim-journey-arrow" aria-hidden="true">→</span>
          </button>
          <button
            className="sim-journey-card sim-manager-entry"
            type="button"
            onClick={() => goTo("manager-view")}
          >
            <span className="sim-journey-icon" aria-hidden="true">▤</span>
            <span className="sim-journey-title">MANAGER VIEW</span>
            <span className="sim-journey-description">Review sample activity</span>
            <span className="sim-journey-arrow" aria-hidden="true">→</span>
          </button>
        </div>
        <button className="sim-exit-link" type="button" onClick={onExit}>
          ← Return to website
        </button>
      </Screen>
    );
  } else if (step === "checkin-lookup") {
    screen = (
      <Screen
        title="Let’s find your reservation"
        description="Enter the confirmation number and last name on your booking."
      >
        <form className="sim-form" onSubmit={handleCheckInSearch} noValidate>
          <FormField
            id="checkin-confirmation"
            label="Confirmation number"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="e.g. EZ-482916"
            value={confirmationNumber}
            onChange={(event) => {
              setConfirmationNumber(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
            error={errorMessage && !confirmationNumber.trim() ? errorMessage : ""}
          />
          <FormField
            id="checkin-last-name"
            label="Guest last name"
            autoComplete="family-name"
            placeholder="As shown on your booking"
            value={lastName}
            onChange={(event) => {
              setLastName(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
            error={errorMessage && confirmationNumber.trim() && !lastName.trim() ? errorMessage : ""}
          />
          <button className="sim-demo-fill" type="button" onClick={loadDemoCheckIn}>
            <span className="sim-demo-fill-icon" aria-hidden="true">✦</span>
            <span>Don’t have a booking? <strong>Try a demo booking</strong></span>
            <span className="sim-demo-fill-arrow" aria-hidden="true">→</span>
          </button>
          {demoMessage && <p className="sim-demo-loaded" role="status">{demoMessage}</p>}
          {errorMessage && confirmationNumber.trim() && lastName.trim() && (
            <p className="sim-alert" role="alert">{errorMessage}</p>
          )}
          <JourneyActions onBack={() => goTo("welcome")} disabled={isBusy}>
            <button className="sim-button sim-button-primary" type="submit" disabled={isBusy}>
              {isBusy ? "Searching…" : "Find my reservation"} <span aria-hidden="true">→</span>
            </button>
          </JourneyActions>
        </form>
        <p className="sim-demo-hint">
          <span aria-hidden="true">ⓘ</span> Demonstration booking credentials are available below.
        </p>
      </Screen>
    );
  } else if (step === "checkin-details") {
    screen = (
      <Screen title="Review your stay" description="Please review your guest and stay details before continuing.">
        <div className="sim-detail-card">
          <GuestAndStayDetails reservation={reservation} />
        </div>
        <h2 className="sim-review-subtitle">Sample charges</h2>
        <ChargeList charges={reservation.charges} total={total} />
        <p className="sim-privacy-note">Fictional reservation details and charges for demonstration only.</p>
        <JourneyActions onBack={() => goTo("checkin-lookup")}>
          <button className="sim-button sim-button-primary" type="button" onClick={() => goTo("checkin-payment")}>
            Continue to payment <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "checkin-verify") {
    screen = (
      <Screen title="Verify guest" description="Demonstrate the guest verification step before reviewing the stay.">
        <div className="sim-verified-guest">
          <span className="sim-avatar" aria-hidden="true">{reservation.guestName.split(" ").map((part) => part[0]).join("")}</span>
          <div>
            <span className="sim-overline">PRIMARY GUEST</span>
            <strong>{reservation.guestName}</strong>
            <span>{reservation.guestCount} guests · {reservation.confirmationNumber}</span>
          </div>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p><strong>Simulated verification only.</strong> No identity document is collected, scanned, or checked.</p>
        </div>
        <JourneyActions onBack={() => goTo("checkin-lookup")} disabled={isBusy}>
          <button className="sim-button sim-button-primary" type="button" onClick={handleVerification} disabled={isBusy}>
            {isBusy ? "Simulating verification…" : "Continue with simulated verification"} <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "checkin-payment") {
    screen = (
      <Screen title="Complete payment" description="Choose a demonstration method and outcome to continue.">
        <div className="sim-payment-total">
          <span>Sample charges</span>
          <strong>{formatCurrency(total)}</strong>
        </div>
        <fieldset className="sim-payment-options">
          <legend>Demo payment method</legend>
          {paymentMethods.map((method) => (
            <label
              className={`sim-payment-option${paymentMethod === method.id ? " is-selected" : ""}`}
              key={method.id}
            >
              <input
                type="radio"
                name="simulated-checkin-payment-method"
                value={method.id}
                checked={paymentMethod === method.id}
                onChange={() => setPaymentMethod(method.id)}
              />
              <span className="sim-radio-indicator" aria-hidden="true" />
              <span className="sim-payment-copy">
                <strong>{method.label}</strong>
                <span>Simulation only · no charge</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p><strong>No real payment is processed.</strong> Do not enter card details. Select an outcome to simulate the flow.</p>
        </div>
        {paymentFeedback && (
          <p className={`sim-payment-feedback ${reservation.paymentStatus === "simulated-approved" ? "is-approved" : "is-attention"}`} role="status">
            {paymentFeedback}
          </p>
        )}
        {errorMessage && <p className="sim-alert" role="alert">{errorMessage}</p>}
        <div className="sim-checkin-payment-outcomes">
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={() => handleCheckInPayment("approved")}
            disabled={!paymentMethod || isBusy}
          >
            {isBusy ? "Simulating…" : "Simulate approval"}
          </button>
          <button
            className="sim-button sim-button-secondary"
            type="button"
            onClick={() => handleCheckInPayment("declined")}
            disabled={!paymentMethod || isBusy}
          >
            Simulate decline
          </button>
          <button
            className="sim-button sim-button-secondary"
            type="button"
            onClick={() => handleCheckInPayment("assisted")}
            disabled={!paymentMethod || isBusy}
          >
            Request staff assistance
          </button>
        </div>
        <JourneyActions onBack={() => goTo("checkin-details")} disabled={isBusy} />
      </Screen>
    );
  } else if (step === "checkin-room") {
    screen = (
      <Screen title="Room & key" description="Confirm the sample room assignment, then simulate key issuance.">
        <div className="sim-room-card">
          <span className="sim-overline">SAMPLE ROOM ASSIGNMENT</span>
          <strong className="sim-room-number">{reservation.roomNumber}</strong>
          <span className="sim-room-type">{reservation.roomType}</span>
          <span className="sim-room-caption">Fictional room details · demonstration only</span>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p><strong>Simulated key only.</strong> No physical key or real access credential is issued.</p>
        </div>
        {!roomAssignmentConfirmed ? (
          <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={confirmSampleRoom}>
            Confirm sample room assignment <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={issueDemoKey}>
            Simulate room-key issuance <span aria-hidden="true">→</span>
          </button>
        )}
        <JourneyActions onBack={() => goTo("checkin-payment")} />
      </Screen>
    );
  } else if (step === "checkin-success") {
    screen = (
      <Screen title="Check-in confirmation" description="Your sample check-in is complete.">
        <div className="sim-success-mark" aria-hidden="true">✓</div>
        <div className="sim-room-card sim-room-card-success">
          <span className="sim-overline">{reservation.guestName} · {reservation.confirmationNumber}</span>
          <span className="sim-overline">ROOM NUMBER</span>
          <strong className="sim-room-number">{reservation.roomNumber}</strong>
          <span className="sim-room-type">{reservation.roomType}</span>
        </div>
        <div className="sim-access-card">
          <span className="sim-overline">SIMULATED CONFIRMATION</span>
          <p>Guest verification, payment outcome, room assignment, and key issuance were simulated. No real payment or access credential was processed or issued.</p>
        </div>
        <div className="sim-detail-card">
          <GuestAndStayDetails reservation={reservation} />
          <ChargeList charges={reservation.charges} total={total} />
        </div>
        <a
          className="sim-button sim-button-secondary sim-button-full"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(
            `EZinn DEMO CHECK-IN CONFIRMATION\n\nGuest: ${reservation.guestName}\nBooking reference: ${reservation.confirmationNumber}\nRoom: ${reservation.roomNumber} · ${reservation.roomType}\nCheck-in: ${formatDate(reservation.checkIn)}\nCheck-out: ${formatDate(reservation.checkOut)}\nSample charges: ${formatCurrency(total)}\nPayment: Simulated approval\nKey: Simulated only; no real key or access credential issued.\n`
          )}`}
          download={`${reservation.confirmationNumber}-demo-confirmation.txt`}
        >
          Download sample confirmation
        </a>
        <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={resetJourney}>
          Start again <span aria-hidden="true">↻</span>
        </button>
      </Screen>
    );
  } else if (step === "extend-lookup") {
    screen = (
      <Screen
        title="Find your stay"
        description="Enter the confirmation number and last name on your booking."
      >
        <form className="sim-form" onSubmit={handleExtendStaySearch} noValidate>
          <FormField
            id="extend-confirmation"
            label="Confirmation number"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="e.g. EZ-482916"
            value={confirmationNumber}
            onChange={(event) => {
              setConfirmationNumber(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
          />
          <FormField
            id="extend-last-name"
            label="Guest last name"
            autoComplete="family-name"
            placeholder="As shown on your booking"
            value={lastName}
            onChange={(event) => {
              setLastName(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
          />
          <button className="sim-demo-fill" type="button" onClick={loadDemoExtendStay}>
            <span className="sim-demo-fill-icon" aria-hidden="true">✦</span>
            <span>Want to see how an extension works? <strong>Try a demo stay</strong></span>
            <span className="sim-demo-fill-arrow" aria-hidden="true">→</span>
          </button>
          {demoMessage && <p className="sim-demo-loaded" role="status">{demoMessage}</p>}
          {errorMessage && <p className="sim-alert" role="alert">{errorMessage}</p>}
          <JourneyActions onBack={() => goTo("welcome")} disabled={isBusy}>
            <button className="sim-button sim-button-primary" type="submit" disabled={isBusy}>
              {isBusy ? "Searching…" : "Find my stay"} <span aria-hidden="true">→</span>
            </button>
          </JourneyActions>
        </form>
        <p className="sim-demo-hint">
          <span aria-hidden="true">ⓘ</span> Fictional sample reservations only.
        </p>
      </Screen>
    );
  } else if (step === "extend-request") {
    screen = (
      <Screen
        title="Request extra nights"
        description="Choose how many additional nights you would like to request."
      >
        <div className="sim-detail-card">
          <dl className="sim-detail-grid">
            <div><dt>Guest</dt><dd>{reservation.guestName}</dd></div>
            <div><dt>Room</dt><dd>{reservation.roomNumber} · {reservation.roomType}</dd></div>
            <div><dt>Confirmation</dt><dd>{reservation.confirmationNumber}</dd></div>
            <div><dt>Current departure</dt><dd>{formatDate(reservation.checkOut)}</dd></div>
          </dl>
        </div>
        <div className="sim-field sim-extension-night-field">
          <label htmlFor="extend-night-count">Additional nights</label>
          <select
            id="extend-night-count"
            value={extensionNights}
            onChange={(event) => {
              setExtensionNights(event.target.value);
              setExtensionAvailabilityChecked(false);
              setPaymentFeedback("");
            }}
          >
            {[1, 2, 3, 4, 5].map((nights) => (
              <option value={nights} key={nights}>
                {nights} {nights === 1 ? "night" : "nights"}
              </option>
            ))}
          </select>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p>Availability and pricing use a fictional sample schedule and do not check real hotel inventory.</p>
        </div>
        <JourneyActions onBack={() => goTo("extend-lookup")}>
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={() => goTo("extend-availability")}
          >
            Check sample availability <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "extend-availability") {
    screen = (
      <Screen title="Check sample availability" description="This check uses only the simulator’s fictional room schedule.">
        <div className="sim-detail-card">
          <dl className="sim-detail-grid">
            <div><dt>Room</dt><dd>{reservation.roomNumber} · {reservation.roomType}</dd></div>
            <div><dt>Current departure</dt><dd>{formatDate(reservation.checkOut)}</dd></div>
            <div><dt>Requested</dt><dd>{requestedExtensionNights} {requestedExtensionNights === 1 ? "extra night" : "extra nights"}</dd></div>
            <div><dt>Requested departure</dt><dd>{extendedDepartureDate ? formatDate(extendedDepartureDate) : "Not available"}</dd></div>
          </dl>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p>The fictional sample schedule allows up to two additional nights per reservation. This is not live inventory information.</p>
        </div>
        {extensionAvailabilityChecked && (
          <p
            className={`sim-payment-feedback ${extensionAvailability.available ? "is-approved" : "is-attention"}`}
            role="status"
          >
            {extensionAvailability.available
              ? "Available in the fictional sample schedule."
              : "Unavailable in the fictional sample schedule. No extension or charge has been applied."}
          </p>
        )}
        <JourneyActions onBack={() => goTo("extend-request")}>
          {extensionAvailabilityChecked && extensionAvailability.available ? (
            <button
              className="sim-button sim-button-primary"
              type="button"
              onClick={() => goTo("extend-review")}
            >
              Review updated stay <span aria-hidden="true">→</span>
            </button>
          ) : (
            <button
              className="sim-button sim-button-primary"
              type="button"
              onClick={checkSampleAvailability}
              disabled={extensionAvailabilityChecked}
            >
              {extensionAvailabilityChecked ? "Choose another night count" : "Check sample availability"}
            </button>
          )}
        </JourneyActions>
      </Screen>
    );
  } else if (step === "extend-review") {
    screen = (
      <Screen title="Review updated stay" description="Review the revised departure date and sample additional charges.">
        <div className="sim-detail-card">
          <dl className="sim-detail-grid">
            <div><dt>Guest</dt><dd>{reservation.guestName}</dd></div>
            <div><dt>Room</dt><dd>{reservation.roomNumber} · {reservation.roomType}</dd></div>
            <div><dt>Current departure</dt><dd>{formatDate(reservation.checkOut)}</dd></div>
            <div><dt>Updated departure</dt><dd>{formatDate(extendedDepartureDate)}</dd></div>
          </dl>
        </div>
        <ChargeList charges={reservation.charges} total={total} />
        <div className="sim-folio-balance">
          <div>
            <span>Additional sample room charge · {requestedExtensionNights} {requestedExtensionNights === 1 ? "night" : "nights"}</span>
            <strong>{formatCurrency(extensionCharge)}</strong>
          </div>
          <div>
            <span>Original sample folio total</span>
            <strong>{formatCurrency(total)}</strong>
          </div>
          <div className="sim-folio-outstanding">
            <span>Updated sample total after extension</span>
            <strong>{formatCurrency(total + extensionCharge)}</strong>
          </div>
        </div>
        <p className="sim-privacy-note">Sample room rate is calculated from this fictional reservation. No real booking is changed.</p>
        <JourneyActions onBack={() => goTo("extend-availability")}>
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={() => goTo("extend-payment")}
          >
            Continue to simulated payment <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "extend-payment") {
    screen = (
      <Screen title="Confirm extension payment" description="Choose a demonstration method and outcome to continue.">
        <fieldset className="sim-payment-options">
          <legend>Demo payment method</legend>
          {paymentMethods.map((method) => (
            <label
              className={`sim-payment-option${paymentMethod === method.id ? " is-selected" : ""}`}
              key={method.id}
            >
              <input
                type="radio"
                name="simulated-extension-payment-method"
                value={method.id}
                checked={paymentMethod === method.id}
                onChange={() => setPaymentMethod(method.id)}
              />
              <span className="sim-radio-indicator" aria-hidden="true" />
              <span className="sim-payment-copy">
                <strong>{method.label}</strong>
                <span>Simulation only · no charge</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="sim-payment-total">
          <span>Additional sample charge</span>
          <strong>{formatCurrency(extensionCharge)}</strong>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p><strong>No real payment is processed.</strong> Do not enter card details. The extension is confirmed only after simulated approval.</p>
        </div>
        {paymentFeedback && (
          <p
            className={`sim-payment-feedback ${reservation.stayExtensionStatus === "confirmed" ? "is-approved" : "is-attention"}`}
            role="status"
          >
            {paymentFeedback}
          </p>
        )}
        <div className="sim-checkin-payment-outcomes">
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={() => handleStayExtensionPayment("approved")}
            disabled={!paymentMethod || isBusy}
          >
            {isBusy ? "Simulating…" : "Simulate approval"}
          </button>
          <button
            className="sim-button sim-button-secondary"
            type="button"
            onClick={() => handleStayExtensionPayment("declined")}
            disabled={!paymentMethod || isBusy}
          >
            Simulate decline
          </button>
          <button
            className="sim-button sim-button-secondary"
            type="button"
            onClick={() => handleStayExtensionPayment("assisted")}
            disabled={!paymentMethod || isBusy}
          >
            Request staff assistance
          </button>
        </div>
        <JourneyActions onBack={() => goTo("extend-review")} disabled={isBusy} />
      </Screen>
    );
  } else if (step === "extend-confirmation") {
    const confirmedExtension = reservation.extensions[reservation.extensions.length - 1];
    screen = (
      <Screen title="Stay extension confirmed" description="Your revised sample stay is ready.">
        <div className="sim-success-mark" aria-hidden="true">✓</div>
        <div className="sim-receipt">
          <div className="sim-receipt-heading">
            <div>
              <span className="sim-overline">SIMULATED STAY UPDATE</span>
              <strong>{reservation.guestName}</strong>
            </div>
            <span className="sim-receipt-status">DEMO</span>
          </div>
          <p className="sim-receipt-meta">
            Room {reservation.roomNumber} · {reservation.confirmationNumber}
          </p>
          <p className="sim-receipt-meta">
            Previous departure: {formatDate(confirmedExtension.previousCheckOut)}
          </p>
          <p className="sim-receipt-meta">
            Revised departure: {formatDate(reservation.checkOut)}
          </p>
          <div className="sim-folio-balance">
            <div>
              <span>Added nights</span>
              <strong>{confirmedExtension.additionalNights}</strong>
            </div>
            <div>
              <span>Extension sample charge</span>
              <strong>{formatCurrency(confirmedExtension.amount)}</strong>
            </div>
            <div className="sim-folio-outstanding">
              <span>Updated sample folio total</span>
              <strong>{formatCurrency(total)}</strong>
            </div>
          </div>
          <p className="sim-receipt-note">Fictional reservation and simulated payment only. No real booking or payment was changed.</p>
        </div>
        <a
          className="sim-button sim-button-secondary sim-button-full"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(
            `EZinn DEMO STAY EXTENSION SUMMARY\n\nGuest: ${reservation.guestName}\nBooking reference: ${reservation.confirmationNumber}\nRoom: ${reservation.roomNumber} · ${reservation.roomType}\nPrevious departure: ${formatDate(confirmedExtension.previousCheckOut)}\nRevised departure: ${formatDate(reservation.checkOut)}\nAdditional nights: ${confirmedExtension.additionalNights}\nExtension sample charge: ${formatCurrency(confirmedExtension.amount)}\nUpdated sample folio total: ${formatCurrency(total)}\nStatus: Simulated extension approved. No real payment or reservation changed.\n`
          )}`}
          download={`${reservation.confirmationNumber}-demo-extension.txt`}
        >
          Download sample stay update
        </a>
        <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={resetJourney}>
          Start again <span aria-hidden="true">↻</span>
        </button>
      </Screen>
    );
  } else if (step === "help-lookup") {
    screen = (
      <Screen
        title="Identify your stay"
        description="Enter the confirmation number and last name on your fictional booking."
      >
        <form className="sim-form" onSubmit={handleNeedHelpSearch} noValidate>
          <FormField
            id="help-confirmation"
            label="Confirmation number"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="e.g. EZ-482916"
            value={confirmationNumber}
            onChange={(event) => {
              setConfirmationNumber(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
          />
          <FormField
            id="help-last-name"
            label="Guest last name"
            autoComplete="family-name"
            placeholder="As shown on your booking"
            value={lastName}
            onChange={(event) => {
              setLastName(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
          />
          <button className="sim-demo-fill" type="button" onClick={loadDemoNeedHelp}>
            <span className="sim-demo-fill-icon" aria-hidden="true">✦</span>
            <span>Use fictional booking details <strong>Try a demo stay</strong></span>
            <span className="sim-demo-fill-arrow" aria-hidden="true">→</span>
          </button>
          {demoMessage && <p className="sim-demo-loaded" role="status">{demoMessage}</p>}
          {errorMessage && <p className="sim-alert" role="alert">{errorMessage}</p>}
          <JourneyActions onBack={() => goTo("welcome")} disabled={isBusy}>
            <button className="sim-button sim-button-primary" type="submit" disabled={isBusy}>
              {isBusy ? "Searching…" : "Find my stay"} <span aria-hidden="true">→</span>
            </button>
          </JourneyActions>
        </form>
        <p className="sim-demo-hint">Fictional reservations only. No real support request is sent.</p>
      </Screen>
    );
  } else if (step === "help-issue") {
    screen = (
      <Screen
        title="How can we help?"
        description="Choose an issue and add a short description for this sample assistance request."
      >
        <div className="sim-detail-card">
          <dl className="sim-detail-grid">
            <div><dt>Guest</dt><dd>{reservation.guestName}</dd></div>
            <div><dt>Booking reference</dt><dd>{reservation.confirmationNumber}</dd></div>
            <div><dt>Room</dt><dd>{reservation.roomNumber} · {reservation.roomType}</dd></div>
          </dl>
        </div>
        <form
          className="sim-form sim-help-form"
          onSubmit={handleAssistanceDetailsSubmit}
          noValidate
        >
          <div className="sim-field">
            <label htmlFor="help-category">What do you need help with?</label>
            <select
              id="help-category"
              value={assistanceCategory}
              aria-invalid={Boolean(errorMessage && !assistanceCategory)}
              aria-describedby={errorMessage && !assistanceCategory ? "help-category-error" : undefined}
              onChange={(event) => {
                setAssistanceCategory(event.target.value);
                setErrorMessage("");
              }}
            >
              <option value="">Select an issue</option>
              {assistanceCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.label}</option>
              ))}
            </select>
            {errorMessage && !assistanceCategory && (
              <span className="sim-field-error" id="help-category-error" role="alert">{errorMessage}</span>
            )}
          </div>
          <div className="sim-field">
            <label htmlFor="help-description">Short description</label>
            <textarea
              id="help-description"
              rows="4"
              maxLength="300"
              value={assistanceDescription}
              aria-invalid={Boolean(errorMessage && assistanceCategory && !assistanceDescription.trim())}
              aria-describedby={
                errorMessage && assistanceCategory && !assistanceDescription.trim()
                  ? "help-description-error"
                  : undefined
              }
              placeholder="Briefly describe what you need."
              onChange={(event) => {
                setAssistanceDescription(event.target.value);
                setErrorMessage("");
              }}
            />
            <span className="sim-character-count">{assistanceDescription.length}/300</span>
            {errorMessage && assistanceCategory && !assistanceDescription.trim() && (
              <span className="sim-field-error" id="help-description-error" role="alert">{errorMessage}</span>
            )}
          </div>
          {errorMessage && assistanceCategory && assistanceDescription.trim() && (
            <p className="sim-alert" role="alert">{errorMessage}</p>
          )}
          <p className="sim-privacy-note">This stays in the fictional simulator session and is not sent to staff.</p>
          <JourneyActions onBack={() => goTo("help-lookup")}>
            <button className="sim-button sim-button-primary" type="submit">
              Review request <span aria-hidden="true">→</span>
            </button>
          </JourneyActions>
        </form>
      </Screen>
    );
  } else if (step === "help-review") {
    const categoryLabel = assistanceCategories.find(
      (category) => category.id === assistanceCategory
    )?.label ?? "Other request";
    screen = (
      <Screen
        title="Review your request"
        description="Check the details before adding this sample ticket to the simulator."
      >
        <div className="sim-detail-card">
          <dl className="sim-detail-grid">
            <div><dt>Guest</dt><dd>{reservation.guestName}</dd></div>
            <div><dt>Booking reference</dt><dd>{reservation.confirmationNumber}</dd></div>
            <div><dt>Room</dt><dd>{reservation.roomNumber} · {reservation.roomType}</dd></div>
            <div><dt>Issue</dt><dd>{categoryLabel}</dd></div>
          </dl>
          <div className="sim-help-description">
            <span>Request details</span>
            <p>{assistanceDescription.trim()}</p>
          </div>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p>Submitting creates a fictional ticket in this simulator session only. No staff are notified and no issue is marked resolved.</p>
        </div>
        <JourneyActions onBack={() => goTo("help-issue")}>
          <button className="sim-button sim-button-primary" type="button" onClick={submitAssistanceRequest}>
            Submit sample request <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "help-confirmation") {
    screen = assistanceTicket ? (
      <Screen
        title="Sample request recorded"
        description="Your ticket is available in this simulator session."
      >
        <div className="sim-success-mark" aria-hidden="true">✓</div>
        <div className="sim-receipt">
          <div className="sim-receipt-heading">
            <div>
              <span className="sim-overline">SIMULATED ASSISTANCE TICKET</span>
              <strong>{assistanceTicket.guestName}</strong>
            </div>
            <span className="sim-receipt-status">DEMO</span>
          </div>
          <p className="sim-receipt-meta">Ticket ID: {assistanceTicket.id}</p>
          <p className="sim-receipt-meta">
            Booking reference: {assistanceTicket.reservationId}
          </p>
          <p className="sim-receipt-meta">
            Issue: {assistanceCategories.find((category) => category.id === assistanceTicket.category)?.label}
          </p>
          <div className="sim-help-description">
            <span>Request details</span>
            <p>{assistanceTicket.description}</p>
          </div>
          <p className="sim-receipt-meta">Sample ticket status: Open in this simulator</p>
          <p className="sim-receipt-note">
            This fictional request is saved for demonstration only. No staff have been notified and the issue has not been resolved.
          </p>
        </div>
        <a
          className="sim-button sim-button-secondary sim-button-full"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(
            `EZinn DEMO ASSISTANCE TICKET\n\nTicket ID: ${assistanceTicket.id}\nGuest: ${assistanceTicket.guestName}\nBooking reference: ${assistanceTicket.reservationId}\nIssue: ${assistanceCategories.find((category) => category.id === assistanceTicket.category)?.label}\nRequest: ${assistanceTicket.description}\nStatus: Open in this simulator session\nCreated: ${assistanceTicket.createdAt}\n\nFictional demonstration only. No staff were notified and the issue has not been resolved.\n`
          )}`}
          download={`${assistanceTicket.id}-demo-ticket.txt`}
        >
          Download sample ticket
        </a>
        <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={resetJourney}>
          Start again <span aria-hidden="true">↻</span>
        </button>
      </Screen>
    ) : (
      <Screen title="Ticket unavailable" description="No sample ticket is selected in this session.">
        <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={resetJourney}>
          Return to simulator <span aria-hidden="true">→</span>
        </button>
      </Screen>
    );
  } else if (step === "manager-view") {
    screen = <ManagerDashboard state={state} onReturn={() => goTo("welcome")} />;
  } else if (step === "checkout-lookup") {
    screen = (
      <Screen
        title="Let’s find your stay"
        description="Enter your room number, booking reference, or both."
      >
        <form className="sim-form" onSubmit={handleCheckOutSearch} noValidate>
          <FormField
            id="checkout-room-number"
            label="Room number"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 806"
            value={roomNumber}
            onChange={(event) => {
              setRoomNumber(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
          />
          <div className="sim-field-divider"><span>OR</span></div>
          <FormField
            id="checkout-booking-reference"
            label="Booking reference"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="e.g. EZ-482916"
            value={checkoutReference}
            onChange={(event) => {
              setCheckoutReference(event.target.value);
              setErrorMessage("");
              setDemoMessage("");
            }}
          />
          <button className="sim-demo-fill" type="button" onClick={loadDemoCheckOut}>
            <span className="sim-demo-fill-icon" aria-hidden="true">✦</span>
            <span>Want to see how check-out works? <strong>Try a demo stay</strong></span>
            <span className="sim-demo-fill-arrow" aria-hidden="true">→</span>
          </button>
          {demoMessage && <p className="sim-demo-loaded" role="status">{demoMessage}</p>}
          {errorMessage && <p className="sim-alert" role="alert">{errorMessage}</p>}
          <JourneyActions onBack={() => goTo("welcome")} disabled={isBusy}>
            <button className="sim-button sim-button-primary" type="submit" disabled={isBusy}>
              {isBusy ? "Searching…" : "Find my stay"} <span aria-hidden="true">→</span>
            </button>
          </JourneyActions>
        </form>
        <p className="sim-demo-hint">
          <span aria-hidden="true">ⓘ</span> Demonstration stay credentials are available below.
        </p>
      </Screen>
    );
  } else if (step === "checkout-summary") {
    screen = (
      <Screen title="Your stay summary" description="Review your folio before checking out.">
        <div className="sim-detail-card">
          <dl className="sim-detail-grid">
            <div><dt>Guest</dt><dd>{reservation.guestName}</dd></div>
            <div><dt>Booking reference</dt><dd>{reservation.confirmationNumber}</dd></div>
            <div><dt>Room</dt><dd>{reservation.roomNumber} · {reservation.roomType}</dd></div>
            <div><dt>Check-in</dt><dd>{formatDate(reservation.checkIn)}</dd></div>
            <div><dt>Check-out</dt><dd>{formatDate(reservation.checkOut)}</dd></div>
          </dl>
        </div>
        <ChargeList charges={reservation.charges} total={total} />
        <div className="sim-folio-balance" aria-label="Folio balance summary">
          <div><span>Folio total</span><strong>{formatCurrency(checkOutBalance.folioTotal)}</strong></div>
          <div><span>Paid to date</span><strong>{formatCurrency(checkOutBalance.paidAmount)}</strong></div>
          <div className="sim-folio-outstanding">
            <span>Outstanding balance</span>
            <strong>{formatCurrency(checkOutBalance.outstandingBalance)}</strong>
          </div>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p>Only the outstanding balance, if any, is due. Amounts already paid will not be charged again.</p>
        </div>
        <JourneyActions onBack={() => goTo("checkout-lookup")} disabled={isBusy}>
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={() => goTo(checkOutBalance.outstandingBalance > 0 ? "checkout-payment" : "checkout-departure")}
          >
            {checkOutBalance.outstandingBalance > 0 ? "Settle outstanding balance" : "Continue to departure"} <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "checkout-payment") {
    screen = (
      <Screen title="Settle outstanding balance" description="Only the unpaid balance is included in this simulated payment.">
        <fieldset className="sim-payment-options">
          <legend>Demo payment method</legend>
          {paymentMethods.map((method) => (
            <label
              className={`sim-payment-option${paymentMethod === method.id ? " is-selected" : ""}`}
              key={method.id}
            >
              <input
                type="radio"
                name="simulated-payment-method"
                value={method.id}
                checked={paymentMethod === method.id}
                onChange={() => {
                  setPaymentMethod(method.id);
                  setErrorMessage("");
                }}
              />
              <span className="sim-radio-indicator" aria-hidden="true" />
              <span className="sim-payment-copy">
                <strong>{method.label}</strong>
                <span>Simulation only · no charge</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="sim-payment-total">
          <span>Outstanding balance</span>
          <strong>{formatCurrency(checkOutBalance.outstandingBalance)}</strong>
        </div>
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p><strong>Payment simulation only.</strong> No card details are requested and no real payment is processed.</p>
        </div>
        {paymentFeedback && (
          <p
            className={`sim-payment-feedback ${reservation.checkOutPaymentStatus === "simulated-approved" ? "is-approved" : "is-attention"}`}
            role="status"
          >
            {paymentFeedback}
          </p>
        )}
        {errorMessage && <p className="sim-alert" role="alert">{errorMessage}</p>}
        <div className="sim-checkin-payment-outcomes">
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={() => handleCheckOutPayment("approved")}
            disabled={!paymentMethod || isBusy}
          >
            {isBusy ? "Simulating…" : "Simulate approval"}
          </button>
          <button
            className="sim-button sim-button-secondary"
            type="button"
            onClick={() => handleCheckOutPayment("declined")}
            disabled={!paymentMethod || isBusy}
          >
            Simulate decline
          </button>
          <button
            className="sim-button sim-button-secondary"
            type="button"
            onClick={() => handleCheckOutPayment("assisted")}
            disabled={!paymentMethod || isBusy}
          >
            Request staff assistance
          </button>
        </div>
        <JourneyActions onBack={() => goTo("checkout-summary")} disabled={isBusy} />
      </Screen>
    );
  } else if (step === "checkout-departure") {
    screen = (
      <Screen title="Confirm departure" description="Review the departure summary before completing this sample checkout.">
        <div className="sim-receipt">
          <div className="sim-receipt-heading">
            <div>
              <span className="sim-overline">SAMPLE STAY</span>
              <strong>{reservation.guestName}</strong>
            </div>
            <span className="sim-receipt-status">DEMO</span>
          </div>
          <p className="sim-receipt-meta">
            Room {reservation.roomNumber} · {reservation.confirmationNumber}
          </p>
          <p className="sim-receipt-meta">
            {formatDate(reservation.checkIn)} – {formatDate(reservation.checkOut)}
          </p>
          <div className="sim-folio-balance">
            <div><span>Folio total</span><strong>{formatCurrency(checkOutBalance.folioTotal)}</strong></div>
            <div><span>Paid to date</span><strong>{formatCurrency(checkOutBalance.paidAmount)}</strong></div>
            <div className="sim-folio-outstanding">
              <span>Remaining balance</span>
              <strong>{formatCurrency(checkOutBalance.outstandingBalance)}</strong>
            </div>
          </div>
        </div>
        {paymentFeedback && (
          <p className="sim-payment-feedback is-approved" role="status">{paymentFeedback}</p>
        )}
        <div className="sim-demo-notice" role="note">
          <span className="sim-notice-icon" aria-hidden="true">i</span>
          <p>Departure updates fictional simulator data only. No real reservation or hotel system is changed.</p>
        </div>
        <JourneyActions onBack={() => goTo(checkOutBalance.outstandingBalance > 0 ? "checkout-payment" : "checkout-summary")}>
          <button
            className="sim-button sim-button-primary"
            type="button"
            onClick={confirmCheckOut}
            disabled={checkOutBalance.outstandingBalance > 0 || isBusy}
          >
            Confirm sample departure <span aria-hidden="true">→</span>
          </button>
        </JourneyActions>
      </Screen>
    );
  } else if (step === "checkout-receipt") {
    screen = (
      <Screen title="Checkout complete" description="Thank you for staying with us. We hope to welcome you back.">
        <div className="sim-success-mark" aria-hidden="true">✓</div>
        <div className="sim-receipt">
          <div className="sim-receipt-heading">
            <div>
              <span className="sim-overline">DEMONSTRATION RECEIPT</span>
              <strong>{reservation.guestName}</strong>
            </div>
            <span className="sim-receipt-status">SIMULATED</span>
          </div>
          <p className="sim-receipt-meta">Room {reservation.roomNumber} · {reservation.confirmationNumber}</p>
          <p className="sim-receipt-meta">
            {formatDate(reservation.checkIn)} – {formatDate(reservation.checkOut)}
          </p>
          <ChargeList charges={reservation.charges} total={total} />
          <div className="sim-folio-balance">
            <div><span>Paid to date</span><strong>{formatCurrency(checkOutBalance.paidAmount)}</strong></div>
            <div className="sim-folio-outstanding">
              <span>Outstanding balance</span>
              <strong>{formatCurrency(checkOutBalance.outstandingBalance)}</strong>
            </div>
          </div>
          <p className="sim-receipt-note">Simulation only. No real payment was processed or reservation changed.</p>
        </div>
        <a
          className="sim-button sim-button-secondary sim-button-full"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(
            `EZinn DEMO CHECK-OUT SUMMARY\n\nGuest: ${reservation.guestName}\nBooking reference: ${reservation.confirmationNumber}\nRoom: ${reservation.roomNumber} · ${reservation.roomType}\nCheck-in: ${formatDate(reservation.checkIn)}\nCheck-out: ${formatDate(reservation.checkOut)}\nFolio total: ${formatCurrency(checkOutBalance.folioTotal)}\nPaid to date: ${formatCurrency(checkOutBalance.paidAmount)}\nOutstanding balance: ${formatCurrency(checkOutBalance.outstandingBalance)}\nStatus: Simulated departure confirmed. No real payment or reservation change.\n`
          )}`}
          download={`${reservation.confirmationNumber}-demo-checkout.txt`}
        >
          Download sample checkout summary
        </a>
        <button className="sim-button sim-button-primary sim-button-full" type="button" onClick={resetJourney}>
          Start again <span aria-hidden="true">↻</span>
        </button>
      </Screen>
    );
  }

  return (
    <div className="ez-simulator">
      <div className="simulator-shell">
        <SimulatorHeader journey={journey} onRestart={resetJourney} isBusy={isBusy} />
        <ProgressIndicator steps={progressSteps} currentStep={step} />
        <div
          className={`simulator-content${step === "manager-view" ? " is-manager-view" : ""}`}
          key={step}
        >
          {screen}
        </div>
        <footer className="simulator-footer">
          <span>EZinn Hospitality</span>
          <span>Secure, seamless, and always welcoming.</span>
        </footer>
        <details className="sim-credentials">
          <summary>View sample booking credentials</summary>
          <div className="sim-credentials-content">
            <p>Use these sample reservations to explore both check-in and check-out. All details and charges are mock data.</p>
            <div className="sim-credential-list">
              {reservations.map((sample) => (
                <div className="sim-credential" key={sample.confirmationNumber}>
                  <strong>{sample.guestName}</strong>
                  <span>Confirmation: <code>{sample.confirmationNumber}</code></span>
                  <span>Last name: <code>{sample.lastName}</code></span>
                  <span>Room: <code>{sample.roomNumber}</code></span>
                </div>
              ))}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}

export default function Simulator({ onExit }) {
  return (
    <SimulatorStateProvider>
      <SimulatorSession onExit={onExit} />
    </SimulatorStateProvider>
  );
}
