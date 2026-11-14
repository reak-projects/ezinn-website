import assert from "node:assert/strict";
import test from "node:test";
import { mockReservations } from "../../data/mockReservations.js";
import {
  calculateExtendedDepartureDate,
  calculateStayExtensionCharge,
  createInitialSimulatorState,
  getManagerOverview,
  getNextAssistanceTicketId,
  getReservationBalance,
  getStayExtensionAvailability,
  simulatorActions,
  simulatorReducer,
} from "./simulatorState.js";

function dispatch(state, type, values = {}) {
  return simulatorReducer(state, { type, ...values });
}

function prepareVerifiedReservation(state, confirmationNumber) {
  return dispatch(state, simulatorActions.recordCheckInVerification, { confirmationNumber });
}

test("check-in approval records a simulated payment and permits room and key completion", () => {
  const originalReservations = structuredClone(mockReservations);
  let state = createInitialSimulatorState();
  const originalState = state;
  const confirmationNumber = "EZ-482916";

  state = prepareVerifiedReservation(state, confirmationNumber);
  state = dispatch(state, simulatorActions.recordCheckInPayment, {
    confirmationNumber,
    outcome: "approved",
    method: "card",
    amount: 729.4,
  });

  assert.equal(state.reservations[0].paymentStatus, "simulated-approved");
  assert.equal(state.transactions[0].type, "check-in");
  assert.equal(state.transactions[0].status, "simulated-approved");
  assert.equal(state.transactions[0].simulated, true);

  state = dispatch(state, simulatorActions.assignRoom, {
    confirmationNumber,
    roomNumber: "806",
    roomType: "Deluxe King",
  });
  state = dispatch(state, simulatorActions.issueDemoKey, { confirmationNumber });
  state = dispatch(state, simulatorActions.completeCheckIn, { confirmationNumber });

  assert.equal(state.reservations[0].roomAssignmentStatus, "assigned");
  assert.equal(state.reservations[0].demoKeyStatus, "simulated-issued");
  assert.equal(state.reservations[0].checkInStatus, "checked-in");
  assert.equal(state.rooms[0].status, "occupied");
  assert.equal(originalState.reservations[0].checkInStatus, "not-checked-in");
  assert.deepEqual(mockReservations, originalReservations);
});

test("declined and assisted payments do not complete check-in", () => {
  const confirmationNumber = "EZ-482916";
  let state = prepareVerifiedReservation(createInitialSimulatorState(), confirmationNumber);

  state = dispatch(state, simulatorActions.recordCheckInPayment, {
    confirmationNumber,
    outcome: "declined",
    method: "card",
    amount: 729.4,
  });
  state = dispatch(state, simulatorActions.assignRoom, {
    confirmationNumber,
    roomNumber: "806",
  });
  state = dispatch(state, simulatorActions.issueDemoKey, { confirmationNumber });
  const afterDecline = dispatch(state, simulatorActions.completeCheckIn, { confirmationNumber });

  assert.equal(afterDecline.reservations[0].checkInStatus, "not-checked-in");
  assert.equal(afterDecline.transactions[0].status, "simulated-declined");
  assert.equal(afterDecline.reservations[0].demoKeyStatus, "not-issued");

  state = dispatch(state, simulatorActions.recordCheckInPayment, {
    confirmationNumber,
    outcome: "assisted",
    method: "card",
    amount: 729.4,
  });
  assert.equal(state.reservations[0].paymentStatus, "assistance-requested");
  assert.equal(state.transactions[1].status, "assistance-requested");
  assert.equal(state.reservations[0].checkInStatus, "not-checked-in");
});

test("check-in payment cannot be recorded before simulated guest verification", () => {
  const state = createInitialSimulatorState();
  const nextState = dispatch(state, simulatorActions.recordCheckInPayment, {
    confirmationNumber: "EZ-482916",
    outcome: "approved",
    method: "card",
    amount: 729.4,
  });

  assert.equal(nextState, state);
  assert.equal(nextState.transactions.length, 0);
});

test("unpaid sample folio is outstanding and approved checkout payment settles only its balance", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  const initialBalance = getReservationBalance(state, confirmationNumber);

  assert.deepEqual(initialBalance, {
    folioTotal: 729.4,
    paidAmount: 0,
    outstandingBalance: 729.4,
  });

  state = dispatch(state, simulatorActions.recordCheckOutPayment, {
    confirmationNumber,
    outcome: "approved",
    method: "card",
    amount: initialBalance.outstandingBalance,
  });

  assert.equal(getReservationBalance(state, confirmationNumber).outstandingBalance, 0);
  assert.equal(state.reservations[0].checkOutPaymentStatus, "simulated-approved");
  assert.equal(state.transactions[0].type, "check-out");
  assert.equal(state.transactions[0].amount, initialBalance.outstandingBalance);
  assert.equal(state.transactions[0].status, "simulated-approved");
  assert.equal(state.transactions[0].simulated, true);

  state = dispatch(state, simulatorActions.completeCheckOut, { confirmationNumber });
  assert.equal(state.reservations[0].checkOutStatus, "checked-out");
  assert.equal(state.reservations[0].roomAssignmentStatus, "unassigned");
  assert.equal(state.rooms[0].status, "available");
});

test("checkout requests only the portion of a partially paid folio that remains outstanding", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  state = dispatch(state, simulatorActions.addTransaction, {
    transaction: {
      reservationId: confirmationNumber,
      type: "check-in",
      method: "card",
      amount: 200,
      status: "simulated-approved",
    },
  });
  const balance = getReservationBalance(state, confirmationNumber);

  assert.deepEqual(balance, {
    folioTotal: 729.4,
    paidAmount: 200,
    outstandingBalance: 529.4,
  });

  state = dispatch(state, simulatorActions.recordCheckOutPayment, {
    confirmationNumber,
    outcome: "approved",
    method: "wallet",
    amount: balance.outstandingBalance,
  });

  assert.equal(state.transactions[1].amount, 529.4);
  assert.equal(getReservationBalance(state, confirmationNumber).paidAmount, 729.4);
  assert.equal(getReservationBalance(state, confirmationNumber).outstandingBalance, 0);
});

test("zero-balance checkout skips payment and releases the sample room after departure confirmation", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  state = dispatch(state, simulatorActions.addTransaction, {
    transaction: {
      reservationId: confirmationNumber,
      type: "check-in",
      method: "card",
      amount: 729.4,
      status: "simulated-approved",
    },
  });

  assert.equal(getReservationBalance(state, confirmationNumber).outstandingBalance, 0);
  state = dispatch(state, simulatorActions.completeCheckOut, { confirmationNumber });

  assert.equal(state.reservations[0].checkOutStatus, "checked-out");
  assert.equal(state.reservations[0].roomAssignmentStatus, "unassigned");
  assert.equal(state.rooms[0].status, "available");
  assert.equal(state.transactions[0].type, "check-in");
});

test("declined checkout payment remains outstanding and cannot complete checkout", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  state = dispatch(state, simulatorActions.recordCheckOutPayment, {
    confirmationNumber,
    outcome: "declined",
    method: "card",
    amount: 729.4,
  });

  assert.equal(getReservationBalance(state, confirmationNumber).outstandingBalance, 729.4);
  assert.equal(state.reservations[0].checkOutPaymentStatus, "simulated-declined");
  assert.equal(state.transactions[0].status, "simulated-declined");

  const afterCompletionAttempt = dispatch(state, simulatorActions.completeCheckOut, {
    confirmationNumber,
  });
  assert.equal(afterCompletionAttempt, state);
  assert.equal(state.reservations[0].checkOutStatus, "not-checked-out");
  assert.equal(state.rooms[0].status, "assigned");
});

test("staff assistance records checkout payment outcome without settling or completing departure", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  state = dispatch(state, simulatorActions.recordCheckOutPayment, {
    confirmationNumber,
    outcome: "assisted",
    method: "wallet",
    amount: 729.4,
  });

  assert.equal(state.reservations[0].checkOutPaymentStatus, "assistance-requested");
  assert.equal(state.transactions[0].status, "assistance-requested");
  assert.equal(getReservationBalance(state, confirmationNumber).outstandingBalance, 729.4);
  assert.equal(
    dispatch(state, simulatorActions.completeCheckOut, { confirmationNumber }),
    state
  );
  assert.equal(state.reservations[0].checkOutStatus, "not-checked-out");
});

test("sample extension availability allows up to two nights and rejects excess or invalid requests", () => {
  const state = createInitialSimulatorState();
  const confirmationNumber = "EZ-482916";

  assert.equal(getStayExtensionAvailability(state, confirmationNumber, 1).available, true);
  assert.equal(getStayExtensionAvailability(state, confirmationNumber, 2).available, true);
  assert.equal(getStayExtensionAvailability(state, confirmationNumber, 3).available, false);
  assert.equal(getStayExtensionAvailability(state, confirmationNumber, 0).available, false);
});

test("stay extension departure dates and sample room charges are calculated accurately", () => {
  const state = createInitialSimulatorState();
  const reservation = state.reservations[0];

  assert.equal(calculateExtendedDepartureDate("2026-11-15", 2), "2026-11-17");
  assert.equal(calculateExtendedDepartureDate("2028-02-28", 1), "2028-02-29");
  assert.equal(calculateExtendedDepartureDate("2026-02-30", 1), null);
  assert.equal(calculateExtendedDepartureDate("2026-11-15", 0), null);
  assert.equal(calculateStayExtensionCharge(reservation, 1), 180);
  assert.equal(calculateStayExtensionCharge(reservation, 2), 360);
});

test("approved stay extension records payment, history, charges, and updated departure date", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  const originalReservations = structuredClone(mockReservations);
  const originalCheckOut = state.reservations[0].checkOut;
  const originalChargeCount = state.reservations[0].charges.length;

  state = dispatch(state, simulatorActions.processStayExtension, {
    confirmationNumber,
    additionalNights: 2,
    outcome: "approved",
    method: "card",
    id: `${confirmationNumber}-extension-1`,
  });

  const reservation = state.reservations[0];
  assert.equal(reservation.checkOut, "2026-11-17");
  assert.equal(reservation.stayExtensionStatus, "confirmed");
  assert.equal(reservation.extensions.length, 1);
  assert.deepEqual(reservation.extensions[0], {
    id: `${confirmationNumber}-extension-1`,
    additionalNights: 2,
    previousCheckOut: originalCheckOut,
    newCheckOut: "2026-11-17",
    amount: 360,
    status: "confirmed",
    paymentTransactionId: `${confirmationNumber}-extension-1`,
    simulated: true,
  });
  assert.equal(reservation.charges.length, originalChargeCount + 1);
  assert.equal(reservation.charges.at(-1).amount, 360);
  assert.equal(state.transactions[0].type, "stay-extension");
  assert.equal(state.transactions[0].status, "simulated-approved");
  assert.equal(state.transactions[0].simulated, true);
  assert.deepEqual(mockReservations, originalReservations);
});

test("unavailable sample room cannot receive an extension or create a transaction", () => {
  const confirmationNumber = "EZ-482916";
  const state = createInitialSimulatorState();
  const unavailable = dispatch(state, simulatorActions.processStayExtension, {
    confirmationNumber,
    additionalNights: 3,
    outcome: "approved",
    method: "card",
  });

  assert.equal(unavailable, state);
  assert.equal(unavailable.reservations[0].checkOut, "2026-11-15");
  assert.equal(unavailable.reservations[0].extensions.length, 0);
  assert.equal(unavailable.transactions.length, 0);
});

test("declined extension payment records outcome without changing departure date or history", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  state = dispatch(state, simulatorActions.processStayExtension, {
    confirmationNumber,
    additionalNights: 1,
    outcome: "declined",
    method: "card",
  });

  assert.equal(state.transactions[0].status, "simulated-declined");
  assert.equal(state.reservations[0].stayExtensionStatus, "payment-declined");
  assert.equal(state.reservations[0].checkOut, "2026-11-15");
  assert.equal(state.reservations[0].extensions.length, 0);
  assert.equal(state.reservations[0].charges.length, 4);
});

test("staff assistance records outcome without changing departure date or confirming extension", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  state = dispatch(state, simulatorActions.processStayExtension, {
    confirmationNumber,
    additionalNights: 1,
    outcome: "assisted",
    method: "wallet",
  });

  assert.equal(state.transactions[0].status, "assistance-requested");
  assert.equal(state.reservations[0].stayExtensionStatus, "assistance-requested");
  assert.equal(state.reservations[0].checkOut, "2026-11-15");
  assert.equal(state.reservations[0].extensions.length, 0);
  assert.equal(state.reservations[0].charges.length, 4);
});

test("assistance ticket creation stores a simulated open ticket linked to a sample reservation", () => {
  const state = createInitialSimulatorState();
  const nextState = dispatch(state, simulatorActions.createAssistanceTicket, {
    ticket: {
      id: "EZH-0001",
      reservationId: "EZ-482916",
      guestName: "Olivia Bennett",
      category: "room-key",
      description: "The sample room-key step needs assistance.",
      createdAt: "2026-11-14T05:56:00.000Z",
    },
  });

  assert.notEqual(nextState, state);
  assert.equal(nextState.assistanceTickets.length, 1);
  assert.deepEqual(nextState.assistanceTickets[0], {
    id: "EZH-0001",
    reservationId: "EZ-482916",
    guestName: "Olivia Bennett",
    category: "room-key",
    description: "The sample room-key step needs assistance.",
    createdAt: "2026-11-14T05:56:00.000Z",
    status: "open",
    simulated: true,
  });
  assert.equal(state.assistanceTickets.length, 0);
});

test("assistance ticket reducer rejects missing or invalid required fields", () => {
  const state = createInitialSimulatorState();
  const incompleteTicket = dispatch(state, simulatorActions.createAssistanceTicket, {
    ticket: {
      id: "EZH-0001",
      reservationId: "EZ-482916",
      guestName: "Olivia Bennett",
      category: "booking",
      description: "   ",
    },
  });
  const unknownReservation = dispatch(state, simulatorActions.createAssistanceTicket, {
    ticket: {
      id: "EZH-0002",
      reservationId: "EZ-000000",
      guestName: "Fictional Guest",
      category: "booking",
      description: "A sample request.",
    },
  });
  const invalidCategory = dispatch(state, simulatorActions.createAssistanceTicket, {
    ticket: {
      id: "EZH-0003",
      reservationId: "EZ-482916",
      guestName: "Olivia Bennett",
      category: "manager-view",
      description: "A sample request.",
    },
  });

  assert.equal(incompleteTicket, state);
  assert.equal(unknownReservation, state);
  assert.equal(invalidCategory, state);
});

test("assistance ticket IDs are unique and new tickets preserve existing tickets", () => {
  let state = createInitialSimulatorState();
  const firstTicket = {
    id: getNextAssistanceTicketId(state.assistanceTickets),
    reservationId: "EZ-482916",
    guestName: "Olivia Bennett",
    category: "booking",
    description: "Please review the sample reservation.",
    createdAt: "2026-11-14T05:56:00.000Z",
  };
  state = dispatch(state, simulatorActions.createAssistanceTicket, { ticket: firstTicket });
  const secondTicket = {
    id: getNextAssistanceTicketId(state.assistanceTickets),
    reservationId: "EZ-735204",
    guestName: "Daniel Kim",
    category: "other",
    description: "A different sample request.",
    createdAt: "2026-11-14T05:57:00.000Z",
  };
  state = dispatch(state, simulatorActions.createAssistanceTicket, { ticket: secondTicket });

  assert.equal(firstTicket.id, "EZH-0001");
  assert.equal(secondTicket.id, "EZH-0002");
  assert.equal(new Set(state.assistanceTickets.map((ticket) => ticket.id)).size, 2);
  assert.deepEqual(
    state.assistanceTickets.map((ticket) => ticket.id),
    ["EZH-0001", "EZH-0002"]
  );
  assert.equal(state.assistanceTickets[0].description, firstTicket.description);
  assert.equal(state.assistanceTickets[1].description, secondTicket.description);
});

test("manager overview calculates sample room counts, pending tickets, and folio balances", () => {
  const state = createInitialSimulatorState();
  const overview = getManagerOverview(state);

  assert.equal(overview.totalSampleReservations, 3);
  assert.equal(overview.occupiedRooms, 0);
  assert.equal(overview.availableRooms, 0);
  assert.equal(overview.pendingAssistanceTickets, 0);
  assert.ok(Math.abs(overview.outstandingBalance - 3053.85) < 0.001);
  assert.deepEqual(
    overview.reservations.map((reservation) => reservation.reservationStatus),
    ["awaiting-check-in", "awaiting-check-in", "awaiting-check-in"]
  );
});

test("manager overview reflects check-in, extension, checkout, tickets, and approved transactions", () => {
  const confirmationNumber = "EZ-482916";
  let state = createInitialSimulatorState();
  const initialBalance = getReservationBalance(state, confirmationNumber).outstandingBalance;

  state = prepareVerifiedReservation(state, confirmationNumber);
  state = dispatch(state, simulatorActions.recordCheckInPayment, {
    confirmationNumber,
    outcome: "approved",
    method: "card",
    amount: initialBalance,
  });
  state = dispatch(state, simulatorActions.assignRoom, {
    confirmationNumber,
    roomNumber: "806",
    roomType: "Deluxe King",
  });
  state = dispatch(state, simulatorActions.issueDemoKey, { confirmationNumber });
  state = dispatch(state, simulatorActions.completeCheckIn, { confirmationNumber });

  let overview = getManagerOverview(state);
  assert.equal(overview.occupiedRooms, 1);
  assert.equal(overview.availableRooms, 0);
  assert.equal(
    overview.reservations[0].reservationStatus,
    "checked-in"
  );

  state = dispatch(state, simulatorActions.processStayExtension, {
    confirmationNumber,
    additionalNights: 1,
    outcome: "approved",
    method: "wallet",
  });
  state = dispatch(state, simulatorActions.createAssistanceTicket, {
    ticket: {
      id: "EZH-0001",
      reservationId: confirmationNumber,
      guestName: "Olivia Bennett",
      category: "payment",
      description: "Please review this sample payment question.",
    },
  });

  overview = getManagerOverview(state);
  assert.equal(overview.reservations[0].checkOut, "2026-11-16");
  assert.equal(overview.reservations[0].extensions.length, 1);
  assert.equal(overview.transactions.length, 2);
  assert.equal(overview.transactions[1].type, "stay-extension");
  assert.equal(overview.transactions.every((transaction) => transaction.simulated), true);
  assert.equal(overview.pendingAssistanceTickets, 1);
  assert.equal(overview.assistanceTickets[0].id, "EZH-0001");
  assert.equal(overview.outstandingBalance, 2324.45);

  state = dispatch(state, simulatorActions.completeCheckOut, { confirmationNumber });
  overview = getManagerOverview(state);
  assert.equal(overview.occupiedRooms, 0);
  assert.equal(overview.availableRooms, 1);
  assert.equal(overview.reservations[0].reservationStatus, "checked-out");

  state = dispatch(state, simulatorActions.updateAssistanceTicket, {
    ticketId: "EZH-0001",
    status: "resolved",
  });
  overview = getManagerOverview(state);
  assert.equal(overview.pendingAssistanceTickets, 0);
  assert.equal(overview.assistanceTickets[0].status, "resolved");
});
